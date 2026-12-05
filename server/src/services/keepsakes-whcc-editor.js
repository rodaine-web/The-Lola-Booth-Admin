import {keepsakesStripe} from './keepsakes-service.js';
import {decryptSecretJson} from './integration-secrets.js';
import crypto from 'node:crypto';
import {env} from '../config/env.js';
import {sessionAssetsForBookDraft} from './keepsakes-photo-access-service.js';
import {verifiedGalleryBytes} from './gallery-media-delivery.js';
import {query,transaction} from '../db/pool.js';
import {AppError} from '../utils/errors.js';
import {assertKeepsakesManager} from './keepsakes-admin-service.js';

export const liveWhccBooks=()=>process.env.APP_ENV==='production'&&process.env.KEEPSAKES_WHCC_LIVE_ENABLED==='true';
export const whccBooksEnabled=()=>process.env.APP_ENV==='staging'||liveWhccBooks();
const api=()=>liveWhccBooks()?'https://apis.whcc.com/api/v1':'https://apis-stage.whcc.com/api/v1';
const configured='/commerce/configured-products';
const adminReturn=()=>'https://'+(liveWhccBooks()?'admin':'stagingadmin')+'.thelolabooth.com/sales/keepsakes?tab=books';

const photoOrigin=()=>liveWhccBooks()?'https://api.thelolabooth.com':'https://stagingapi.thelolabooth.com';
const photoLifetimeSeconds=20*60;
const unavailable=()=>new AppError('The WHCC test photo is unavailable.',404,'WHCC_PHOTO_UNAVAILABLE');

function photoSignature(draftId,revision,assetId,expires){
 if(!process.env.INTEGRATION_SECRET_KEY&&!process.env.JWT_SECRET)throw unavailable();
 return crypto.createHmac('sha256',env.integrationSecretKey)
  .update(`whcc-test-photo:${draftId}:${revision}:${assetId}:${expires}`).digest('base64url');
}

async function authorizedDraftPhotos(draft){
 const {assets}=await sessionAssetsForBookDraft(draft.photo_session_id);
 const photographs=new Map(assets.filter(item=>
  item.kind!=='EXTRACTED_CROP'&&(draft.audience==='CLIENT'||item.merchandise_eligible)&&
  ['image/jpeg','image/png'].includes(item.mime_type)
 ).map(item=>[item.id,item]));
 if(draft.books.length!==1||!draft.books[0].photos?.length||draft.books[0].photos.some(id=>!photographs.has(id))){
  throw new AppError('Refresh the draft with authorized JPEG or PNG photos before opening WHCC.',422,'WHCC_PHOTOS_UNAVAILABLE');
 }
 return photographs;
}

export async function whccDraftPhoto({draftId,revision,assetId,expires,signature}){
 const now=Math.floor(Date.now()/1000);
 if(!whccBooksEnabled()||expires<=now||expires>now+photoLifetimeSeconds||!/^[A-Za-z0-9_-]{43}$/.test(signature))throw unavailable();
 const expected=photoSignature(draftId,revision,assetId,expires);
 if(!crypto.timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))throw unavailable();
 async function currentAsset(){
  const {rows:[draft]}=await query("SELECT books,audience,photo_session_id FROM keepsakes_book_drafts WHERE id=$1 AND revision=$2 AND status<>'ORDERED'",[draftId,revision]);
  if(!draft?.books[0]?.photos?.includes(assetId))throw unavailable();
  const asset=(await authorizedDraftPhotos(draft)).get(assetId);
  if(!asset)throw unavailable();
  return asset;
 }
 const asset=await currentAsset();
 const bytes=await verifiedGalleryBytes(asset,async()=>{
  const current=await currentAsset();
  if(current.checksum!==asset.checksum)throw unavailable();
 });
 return {bytes,mime:asset.mime_type};
}

export async function whcc(path,body,request=fetch,idempotencyKey){
 const key=liveWhccBooks()?process.env.WHCC_PRODUCTION_API_KEY:process.env.WHCC_TEST_API_KEY;
 if(!whccBooksEnabled()||!key)throw new AppError('The WHCC credential is missing for this environment.',409,'WHCC_TEST_UNAVAILABLE');
 const response=await request(api()+path,{
  method:body?'POST':'GET',
  headers:{Authorization:'Bearer '+key,'WHCC-API-Version':'2026-10',...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{}),...(body?{'Content-Type':'application/json'}:{})},
  body:body?JSON.stringify(body):undefined,
  signal:AbortSignal.timeout(12000),redirect:'error',
 });
 if(!response.ok)throw new AppError(`WHCC rejected the request (${response.status}).`,502,'WHCC_EDITOR_FAILED');
 return response.json();
}

export async function openWhccTestEditor(draftId,user,{request=fetch}={}){
 assertKeepsakesManager(user);
 const project=await transaction(async()=>{
  const {rows:[draft]}=await query(`SELECT d.revision,d.status,d.books,d.audience,d.photo_session_id,v.kind,v.provider,v.provider_product_id,v.verified_at,v.specification
   FROM keepsakes_book_drafts d JOIN keepsakes_book_variants v ON v.id=d.variant_id
   WHERE d.id=$1 FOR UPDATE OF d`,[draftId]);
  if(!draft)throw new AppError('Book draft unavailable.',404,'NOT_FOUND');
  const {rowCount:proofPending}=await query(`SELECT 1 FROM keepsakes_book_proofs WHERE draft_id=$1 AND revision=$2
   AND COALESCE(response,'APPROVED') <> 'REVISION_REQUESTED'`,[draftId,draft.revision]);
  if(proofPending)throw new AppError('This project is locked for proof review.',409,'WHCC_PROOF_LOCKED');
  const expected=draft.kind==='ALBUM'?'album':'hardcover-book';
  const selections=draft.specification?.selections;
  if(draft.provider!=='WHCC'||draft.provider_product_id!==expected||!draft.verified_at||!selections?.size||draft.status==='ORDERED'||draft.books.length!==1){
   throw new AppError('Open a current single-book draft with a verified WHCC mapping.',422,'WHCC_MAPPING_REQUIRED');
  }
  const {rows:[saved]}=await query('SELECT configured_product_id FROM keepsakes_whcc_book_projects WHERE draft_id=$1 AND revision=$2',[draftId,draft.revision]);
  if(saved)return saved.configured_product_id;
  await authorizedDraftPhotos(draft);
  const expires=Math.floor(Date.now()/1000)+photoLifetimeSeconds;
  const images=draft.books[0].photos.map(assetId=>{
   const signature=photoSignature(draftId,draft.revision,assetId,expires);
   const url=`${photoOrigin()}/api/keepsakes/books/whcc-assets/${draftId}/${draft.revision}/${assetId}?expires=${expires}&signature=${signature}`;
   return {url};
  });
  const result=await whcc(configured,{configuredProducts:[{productId:expected,selections,images}]},request);
  const id=result.items?.[0]?.configuredProductId;
  if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw new AppError('WHCC did not return a configured product.',502,'WHCC_EDITOR_FAILED');
  await query('INSERT INTO keepsakes_whcc_book_projects(draft_id,revision,configured_product_id) VALUES($1,$2,$3)',[draftId,draft.revision,id]);
  return id;
 });
 const result=await whcc(configured+'/'+encodeURIComponent(project)+'/edit-link',{
  redirects:{complete:{text:'Return to Lola',url:adminReturn()+'&whccEditor=%EDITOR_ID%'},cancel:{text:'Return to Lola',url:adminReturn()}},
  settings:{hidePricing:true},
 },request);
 const editUrl=URL.parse(result.actions?.edit?.url||'');
 if(!editUrl||editUrl.origin!==(liveWhccBooks()?process.env.WHCC_LIVE_EDITOR_ORIGIN:'https://editor-stage.dragdrop.design')||editUrl.username||editUrl.password){
  throw new AppError('WHCC did not return an approved editor link.',502,'WHCC_EDITOR_FAILED');
 }
 return {editUrl:editUrl.href};
}

export async function readWhccTestEditor(draftId,user,{request=fetch}={}){
 assertKeepsakesManager(user);
 const {rows:[project]}=await query(`SELECT p.configured_product_id FROM keepsakes_whcc_book_projects p
  JOIN keepsakes_book_drafts d ON d.id=p.draft_id AND d.revision=p.revision WHERE d.id=$1`,[draftId]);
 if(!project)throw new AppError('Open the WHCC test editor for this revision first.',404,'WHCC_PROJECT_MISSING');
 const id=project.configured_product_id;
 const result=await whcc(configured+'?ids='+encodeURIComponent(id),null,request);
 const item=result.items?.find(row=>row.configuredProductId===id);
 if(!item)throw new AppError('WHCC did not return the test project.',502,'WHCC_EDITOR_FAILED');
 return {status:item.status==='ready'?'READY':item.status==='failed'?'NEEDS_WORK':'PENDING'};
}


export const whccSandboxAddress=Object.freeze({
 name:'LOLA Sandbox Test',addr1:'3005 Eagandale Place',city:'Eagan',state:'MN',zip:'55121',country:'US',
});

export function validateWhccBookQuote(quote,configuredProductId,quantity){
 const item=quote.items?.[0];
 if(quote.items?.length!==1||item.configuredProductId!==configuredProductId||item.quantity!==quantity)
  throw new AppError('WHCC returned a quote for a different project or quantity.',409,'WHCC_QUOTE_ITEM_MISMATCH');
 if(quote.validation?.isValidForSubmit!==true||item.isValidForOrder!==true){
  const codes=[...new Set((Array.isArray(item.validationSummary)?item.validationSummary:[])
   .filter(entry=>entry.level==='error'&&Number.isSafeInteger(entry.id)).map(entry=>entry.id))].slice(0,8);
  const suffix=codes.length?' (validation codes: '+codes.join(', ')+')':'';
  throw new AppError('WHCC has not accepted this project and shipping address for ordering'+suffix+'.',409,'WHCC_NOT_READY');
 }
 const shipping=quote.totalPrice?.subtotals?.shipping;
 const dollars=String(shipping?.value??'');
 if(shipping?.code!=='USD'||!/^\d{1,6}(?:\.\d{1,2})?$/.test(dollars))
  throw new AppError('WHCC did not return a USD shipping charge for this address.',409,'WHCC_SHIPPING_QUOTE_MISSING');
 const [whole,fraction='']=dollars.split('.');
 return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}

export async function quoteWhccSandboxBook(configuredProductId,quantity,address,{request=fetch}={}){
 const quote=await whcc('/commerce/submissions/calculate',bookPayload(configuredProductId,quantity,address),request);
 return validateWhccBookQuote(quote,configuredProductId,quantity);
}

export function bookPayload(configuredProductId,quantity,address){
 return {items:[{configuredProductId,quantity}],
  shipping:{type:'dropship',priority:'dropship_lowest_cost',address}};
}

export async function submitWhccSandboxBook(draftId,user,{request=fetch}={}){
 assertKeepsakesManager(user);
 if(!whccBooksEnabled()||(liveWhccBooks()&&process.env.KEEPSAKES_FULFILLMENT_ENABLED!=='true'))throw unavailable();
 return transaction(async()=>{
  const {rows:[draft]}=await query(`SELECT d.revision,d.status,d.approved_revision,p.configured_product_id,p.sandbox_submission_id,d.books
   FROM keepsakes_book_drafts d JOIN keepsakes_whcc_book_projects p ON p.draft_id=d.id AND p.revision=d.revision
   WHERE d.id=$1 FOR UPDATE OF d,p`,[draftId]);
  if(!draft||draft.status!=='APPROVED'||draft.approved_revision!==draft.revision){
   throw new AppError('A current approved proof and WHCC editor project are required.',409,'WHCC_PROOF_REQUIRED');
  }
  if(draft.sandbox_submission_id)return {submissionId:draft.sandbox_submission_id};
  const id=draft.configured_product_id;
  const {rows:[payment]}=await query('SELECT * FROM keepsakes_book_test_payments WHERE draft_id=$1 AND revision=$2',[draftId,draft.revision]);
  if(!payment)throw new AppError('Complete Stripe checkout for this revision first.',409,'WHCC_PAYMENT_REQUIRED');
  const stripe=await keepsakesStripe('checkout/sessions/'+encodeURIComponent(payment.stripe_session_id));
  if(stripe.livemode!==liveWhccBooks()||stripe.payment_status!=='paid'||stripe.status!=='complete'||stripe.currency!=='usd'||
    stripe.amount_subtotal!==payment.subtotal_cents||stripe.total_details?.amount_shipping!==payment.shipping_cents||
    stripe.automatic_tax?.status!=='complete'||stripe.metadata?.lola_book!==draftId||
    stripe.metadata?.revision!==String(draft.revision)){
   throw new AppError('Stripe has not confirmed the matching payment.',409,'WHCC_PAYMENT_REQUIRED');
  }
  if(liveWhccBooks()){
   if(typeof stripe.payment_intent!=='string'||!/^pi_[A-Za-z0-9]+$/.test(stripe.payment_intent))
    throw new AppError('Stripe payment reference is unavailable.',409,'WHCC_PAYMENT_REQUIRED');
   const intent=await keepsakesStripe('payment_intents/'+stripe.payment_intent+'?expand%5B%5D=latest_charge');
   const charge=intent.latest_charge;
   if(intent.status!=='succeeded'||intent.livemode!==true||intent.amount_received!==stripe.amount_total||
    charge?.paid!==true||charge.amount_refunded!==0||charge.disputed!==false)
    throw new AppError('Resolve the Stripe payment before sending this order to WHCC.',409,'WHCC_PAYMENT_REQUIRED');
  }
  const address=decryptSecretJson(payment.address_ciphertext);
  const collected=stripe.collected_information?.shipping_details?.address;
  const match=(a,b)=>Boolean(a&&b)&&a.trim().toLowerCase()===b.trim().toLowerCase();
  if(!collected||collected.line2||![[collected.line1,address.addr1],[collected.city,address.city],
   [collected.state,address.state],[collected.postal_code,address.zip],[collected.country,address.country]].every(([a,b])=>match(a,b)))
   throw new AppError('Stripe shipping must match the quoted address before fulfillment.',409,'WHCC_SHIPPING_MISMATCH');
  const payload=bookPayload(id,draft.books[0].copies,address);
  await quoteWhccSandboxBook(id,draft.books[0].copies,address,{request});
  const result=await whcc('/commerce/submissions',payload,request,`lola-${liveWhccBooks()?'live':'test'}-book-${draftId}-${draft.revision}`);
  if(typeof result.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(result.id))throw new AppError('WHCC returned an invalid submission reference.',502,'WHCC_EDITOR_FAILED');
  await query('UPDATE keepsakes_whcc_book_projects SET sandbox_submission_id=$3 WHERE draft_id=$1 AND revision=$2',[draftId,draft.revision,result.id]);
  return {submissionId:result.id};
 });
}

export async function readWhccSandboxBook(draftId,user,{request=fetch}={}){
 assertKeepsakesManager(user);
 const {rows:[project]}=await query(`SELECT p.sandbox_submission_id FROM keepsakes_whcc_book_projects p
  JOIN keepsakes_book_drafts d ON d.id=p.draft_id AND d.revision=p.revision WHERE d.id=$1`,[draftId]);
 if(!project?.sandbox_submission_id)throw new AppError('This draft has no WHCC test submission.',404,'WHCC_SUBMISSION_MISSING');
 const result=await whcc('/commerce/submissions/'+encodeURIComponent(project.sandbox_submission_id),null,request);
 const orders=(result.orders||[]).map(order=>({confirmationId:order.confirmationId,status:order.status,orderNumber:order.orderNumber}));
 let fulfillment=[];
 if(orders.length){
  const list=await whcc('/fulfillment/orders?sourceOrderId='+encodeURIComponent(project.sandbox_submission_id),null,request);
  fulfillment=await Promise.all((list.items||[]).slice(0,10).map(async item=>{
   const orderId=item.links?.self?.match(/^\/api\/v1\/fulfillment\/orders\/(FO_[A-Za-z0-9]{14}|\d{1,22})$/)?.[1];
   const detail=orderId?await whcc('/fulfillment/orders/'+orderId,null,request):item;
   return {orderNumber:detail.orderNumber,status:detail.status,shipments:(detail.shipments||[]).map(shipment=>({
    carrier:shipment.carrier,shippingMethod:shipment.shippingMethod,trackingNumber:shipment.trackingNumber,
   }))};
  }));
 }
 return {submissionId:project.sandbox_submission_id,status:result.status,orders,fulfillment};
}
