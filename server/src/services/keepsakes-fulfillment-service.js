import {keepsakesEnabled,keepsakesMode,keepsakesEmailAllowed,keepsakesProviderAllowed} from '../../../shared/keepsakes-environment.js';
import {orderHasGlobalHold} from '../../../shared/keepsakes-order-workflow.js';
import {refundedOrderHold,remainingItemUnits} from '../../../shared/keepsakes-refunds.js';
import {syncKeepsakesOrder} from './keepsakes-lifecycle-service.js';
import {variableInsertProduct} from '../../../shared/keepsakes-core-catalogue.js';
import {previewTemplateFor} from '../../../shared/keepsakes-preview-templates.js';
import crypto from 'node:crypto';
import {query,transaction} from '../db/pool.js';
import {AppError} from '../utils/errors.js';
import {keepsakesStaging} from '../../../shared/keepsakes.js';
import {assertKeepsakes,addressForProdigi,keepsakesStripe,keepsakesSnapshot} from './keepsakes-service.js';
import {decryptSecretJson} from './integration-secrets.js';
import {verifiedGalleryBytes} from './gallery-media-delivery.js';
import {galleryStorage} from './gallery-storage.js';
import {renderKeepsakesArtwork,renderVariableInsertArtwork} from './keepsakes-artwork.js';
import {createProdigiDraft,submitProdigiOrder,getProdigiOrder,prodigiShipments,prodigiQuote,prodigiMoneyCents} from './prodigi-service.js';
import {sendCommunication,brandedEmailHtml} from './automation-service.js';
import {withKeepsakesOrderLock} from './keepsakes-order-lock.js';
import {STANDARD_POSTCARD_TEMPLATE,STANDARD_POSTCARD_SHA256} from '../../../shared/postcard-template.js';
import {standardPostcardBack} from './keepsakes-postcard-template.js';
import {configureWhccPrint,prepareWhccPrintSubmission,submitWhccPrint,whccPrintAddress} from './keepsakes-whcc-print.js';

const fail=(message,code='KEEPSAKES_FULFILLMENT_REVIEW')=>new AppError(message,409,code);
const secret=()=>process.env.INTEGRATION_SECRET_KEY;
const sign=value=>crypto.createHmac('sha256',secret()).update(value).digest('base64url');
export function keepsakesArtworkToken(id,index,checksum,expires=Math.floor(Date.now()/1000)+7*86400){
 const payload=Buffer.from(JSON.stringify({id,index,checksum,expires})).toString('base64url');return `${payload}.${sign(payload)}`;
}
export async function keepsakesSupplierArtwork(token){
 assertKeepsakes();const [payload,signature,...extra]=String(token).split('.');
 if(!payload||payload.length>1000||!/^[-\w]{43}$/.test(signature||'')||extra.length||!crypto.timingSafeEqual(Buffer.from(signature),Buffer.from(sign(payload))))throw fail('Artwork unavailable.','KEEPSAKES_ARTWORK_UNAVAILABLE');
 let data;try{data=JSON.parse(Buffer.from(payload,'base64url').toString());}catch{throw fail('Artwork unavailable.');}
 if(!Number.isInteger(data.expires)||data.expires<Date.now()/1000||!Number.isInteger(data.index)||data.index<0)throw fail('Artwork link expired.');
 const f=(await query(`SELECT f.artwork,o.paid_at,o.refunded_cents,o.item_refunds_managed,o.total_cents,o.status FROM keepsakes_fulfillments f JOIN keepsakes_orders o ON o.id=f.order_id WHERE f.id=$1`,[data.id])).rows[0],art=f?.artwork?.[data.index];
 if(!f?.paid_at||refundedOrderHold(f)||['CANCELLED','REFUNDED','REFUND_PENDING'].includes(f.status)||!art||art.checksum!==data.checksum)throw fail('Artwork unavailable.');
 return verifiedGalleryBytes({...art,mime_type:'image/png'},async()=>{},{maxBytes:20*1024*1024});
}
async function savedArtwork(f,item){
 if(f.artwork.length)return f.artwork;
 if(item.eventDesign)throw fail('Upload the approved event print file before fulfillment.');
 const selected=item.assets[0],media=(await query('SELECT * FROM gallery_media WHERE id=$1 AND checksum=$2',[selected.mediaId,selected.checksum])).rows[0];
 if(!media)throw fail('The purchased photo source changed.');
 const bytes=await verifiedGalleryBytes(media),rendered=variableInsertProduct(item.product,item.variant)?await renderVariableInsertArtwork({bytes,key:item.product.key,customization:item.customization,ratio:previewTemplateFor(item.product.key,{variant:item.variant})?.physicalAspectRatio}):await renderKeepsakesArtwork({bytes,spec:item.variant.printSpec,allowUpscale:item.printReviewPolicy?.allowUpscale===true,customization:{...item.customization,positionX:item.customization.x,positionY:item.customization.y}});
 const storage=galleryStorage(),key=await storage.put(rendered.buffer,'image/png');
 const artwork=[{storage_key:key,storage_provider:storage.provider,checksum:rendered.sha256,size_bytes:rendered.buffer.length,md5:crypto.createHash('md5').update(rendered.buffer).digest('hex'),spec:rendered.spec,productionSizing:rendered.productionSizing,sourceChecksum:selected.checksum}];
 await query('UPDATE keepsakes_fulfillments SET artwork=$2,updated_at=now() WHERE id=$1',[f.id,JSON.stringify(artwork)]);return artwork;
}
function supplierUrl(f,art,index=0){
 const origin=f.provider==='WHCC'&&keepsakesMode()==='LIVE'?'https://api.thelolabooth.com':
  process.env.KEEPSAKES_ARTWORK_ORIGIN||process.env.PUBLIC_BASE_URL;
 if(!origin?.startsWith('https://'))throw fail('A public HTTPS artwork endpoint is required.');
 const url=new URL(origin);
 const allowed=keepsakesMode()==='LIVE'?url.hostname==='api.thelolabooth.com':/^(stagingapi\.thelolabooth\.com|[a-z0-9-]+\.up\.railway\.app)$/.test(url.hostname);
 if(!allowed||url.username||url.password||url.port)throw fail('Use the API artwork origin for this environment.');
 return `${url.origin}/api/keepsakes/artwork/${keepsakesArtworkToken(f.id,index,art.checksum)}`;
}
async function fulfillWhccPrint(f,order,item,contact){
 if(f.provider_order_id)return reconcileWhccPrint(f);
 if(f.whcc_dispatch_started_at)throw fail('Reconcile the original WHCC submission before another dispatch.','WHCC_DISPATCH_UNKNOWN');
 if(!item.eventDesign||!f.artwork?.[0]||remainingItemUnits(item)!==item.units||
  !Number.isSafeInteger(item.shippingCents)||item.shippingCents<0)throw fail('Review the approved print, quantity and shipping quote before dispatch.');
 const reference=`lola-whcc-print-${order.mode.toLowerCase()}-${f.id}`;
 let configuredId=f.whcc_configured_product_id;
 if(!configuredId){
  configuredId=await configureWhccPrint(item.product.key,supplierUrl(f,f.artwork[0]),reference);
  await query('UPDATE keepsakes_fulfillments SET whcc_configured_product_id=$2 WHERE id=$1',[f.id,configuredId]);
 }
 const address=whccPrintAddress(item.shippingAddress||contact.shippingAddress);
 const {payload,shippingCents}=await prepareWhccPrintSubmission(configuredId,item.units,address,{productKey:item.product.key});
 if(shippingCents>item.shippingCents)throw fail('WHCC shipping increased after checkout. Review before fulfillment.');
 await query('UPDATE keepsakes_fulfillments SET whcc_dispatch_started_at=now() WHERE id=$1',[f.id]);
 const id=await submitWhccPrint(payload,reference);
 await query("UPDATE keepsakes_fulfillments SET provider_order_id=$2,shipping_cost_cents=$3,status='SUBMITTED',submitted_at=now(),lease_until=NULL,next_attempt_at=now()+interval '15 minutes',updated_at=now() WHERE id=$1",[f.id,id,shippingCents]);
}
async function reconcileWhccPrint(f){
 const {readWhccPrintSubmission}=await import('./keepsakes-whcc-print.js');
 const {status,tracking}=await readWhccPrintSubmission(f.provider_order_id);
 await query("UPDATE keepsakes_fulfillments SET status=$2,tracking=$3,lease_until=NULL,next_attempt_at=now()+interval '15 minutes',updated_at=now() WHERE id=$1",
  [f.id,status,JSON.stringify(tracking)]);
}
export function prodigiDraftMayRetry(current,error,attempts){
 return current?.status==='draft'&&Array.isArray(current.issues)&&current.issues.length===0
  &&error?.code==='PRODIGI_REQUEST_FAILED'&&[400,409,429,502,503,504].includes(error.details?.providerStatus)
  &&Number.isInteger(attempts)&&attempts>=1&&attempts<3;
}
async function fulfillProdigi(f,order,item,contact){
 const artwork=await savedArtwork(f,item);let current;
 if(f.provider_order_id)current=await getProdigiOrder(f.provider_order_id);
 else{
  const shippingAddress=addressForProdigi(contact.shippingAddress),quote=await prodigiQuote({items:[{catalogueVariantId:item.variant.sku,quantity:item.units,attributes:item.variant.attributes||{},assets:[{printArea:item.variant.printArea||'default'}]}],shippingAddress,shippingMethod:'standard',currencyCode:'USD'});
  if(prodigiMoneyCents(quote.total)>prodigiMoneyCents(item.supplierQuote.total))throw fail('Supplier costs increased after checkout. Review before fulfillment.');
  const draft=await createProdigiDraft({merchantReference:`lola-keepsakes:${f.id}`,recipient:{name:contact.shippingAddress.name,email:contact.email,address:shippingAddress},shippingMethod:'standard',items:[{sku:item.variant.sku,quantity:item.units,sizing:'fitPrintArea',attributes:item.variant.attributes||{},assets:[{printArea:item.variant.printArea||'default',url:supplierUrl(f,artwork[0]),md5Hash:artwork[0].md5}]}],submit:false},`lola-keepsakes:${f.id}`);
  if(!draft.id)throw fail('Prodigi did not return a draft order identifier.');
  await query('UPDATE keepsakes_fulfillments SET provider_order_id=$2,provider_cost_cents=$3,shipping_cost_cents=$4,updated_at=now() WHERE id=$1',[f.id,draft.id,prodigiMoneyCents(quote.total)-prodigiMoneyCents(quote.shipping),prodigiMoneyCents(quote.shipping)]);
  current=await getProdigiOrder(draft.id);
 }
 if(current.status==='draft'){
  try{await submitProdigiOrder(current.id);}
  catch(error){
   // Accepted drafts may be readable before the supplier can submit them.
   // Reconcile the durable ID first; never create a replacement order.
   current=await getProdigiOrder(current.id);
   if(current.status==='draft'){
    if(prodigiDraftMayRetry(current,error,f.attempts)){
     await query("UPDATE keepsakes_fulfillments SET status='RETRY',lease_until=NULL,next_attempt_at=now()+interval '30 seconds',last_error='PRODIGI_SUBMISSION_PENDING',updated_at=now() WHERE id=$1",[f.id]);return;
    }
    throw error;
   }
  }
  current=await getProdigiOrder(current.id);
 }
 const known=['draft','pending_submission','submitted','in_production','on_hold','paused','partially_shipped','shipped','completed','cancelled','failed'];
 if(!known.includes(current.status))throw fail('Prodigi returned an unknown order state. Reconcile it before retrying.');
 let tracking=[];
 if(['partially_shipped','shipped','completed'].includes(current.status)){
  const shipments=await prodigiShipments(current.id),rows=Array.isArray(shipments)?shipments:shipments.shipments||[];
  tracking=rows.map(s=>({carrier:s.carrier,trackingNumber:s.trackingNumber,trackingUrl:s.trackingUrl,dispatchedAt:s.dispatchedAt,deliveredAt:s.deliveredAt}));
 }
 const status=['failed','on_hold','paused'].includes(current.status)?'REQUIRES_REVIEW':current.status==='completed'?'COMPLETE':current.status==='cancelled'?'CANCELLED':current.status==='shipped'?'SHIPPED':'SUBMITTED';
 await query("UPDATE keepsakes_fulfillments SET status=$2,tracking=$3,lease_until=NULL,submitted_at=COALESCE(submitted_at,now()),next_attempt_at=now()+interval '15 minutes',last_error=$4,updated_at=now() WHERE id=$1",[f.id,status,JSON.stringify(tracking),status==='REQUIRES_REVIEW'?`Prodigi state: ${current.status}`:null]);
}
async function fulfillLob(f,order,item){
 const {sendKeepsakesLob,reconcileKeepsakesLob,renderKeepsakesPostcardBack}=await import('./keepsakes-lob.js');
 if(f.provider_order_id){
  const status=await reconcileKeepsakesLob(f.provider_order_id,fetch,process.env,{liveEvent:order.mode==='LIVE'&&Boolean(item.eventDesign)});
  const events=status.tracking_events||[],failed=Boolean(status.failure_code)||['failed','rejected','deleted'].includes(status.status),delivered=events.some(e=>e.name==='Delivered'||e.type==='postcard.delivered');
  await query("UPDATE keepsakes_fulfillments SET status=$3,tracking=$2,lease_until=NULL,next_attempt_at=now()+interval '1 day',last_error=$4,updated_at=now() WHERE id=$1",[f.id,JSON.stringify([{providerStatus:status.status,expectedDelivery:status.expected_delivery_date,mailingDate:status.send_date,events}]),failed?'REQUIRES_REVIEW':delivered?'COMPLETE':'SUBMITTED',failed?'Lob reported a postcard failure.':null]);return;
 }
 const {postcardRecord,ensurePostcardProof,postcardProofFingerprint}=await import('./keepsakes-postcard-proof-service.js');
 await savedArtwork(f,item);const record=await postcardRecord(f.id),proof=await ensurePostcardProof(record),fingerprint=postcardProofFingerprint(proof);
 if(proof.address_fingerprint!==record.addressFingerprint)throw fail('The mailing addresses changed. Review a new postcard proof.','KEEPSAKES_POSTCARD_PROOF_CHANGED');
 if(proof.approved_revision!==proof.revision||proof.approved_fingerprint!==fingerprint){await query("UPDATE keepsakes_fulfillments SET status='AWAITING_ARTWORK_APPROVAL',lease_until=NULL,last_error=NULL,updated_at=now() WHERE id=$1",[f.id]);return;}
 if(proof.dispatch_started_at&&Date.now()-new Date(proof.dispatch_started_at).getTime()>23*3600000)throw fail('Lob idempotency window expired. Reconcile the original request before retry.');
 const front=await verifiedGalleryBytes(proof.front),back=await verifiedGalleryBytes(proof.back);
 await query("UPDATE keepsakes_postcard_proofs SET dispatch_started_at=COALESCE(dispatch_started_at,now()),dispatch_state='SENDING' WHERE fulfillment_id=$1",[f.id]);
 try{const result=await sendKeepsakesLob({idempotencyKey:`keepsakes:${f.id}${proof.revision===1?'':':r'+proof.revision}`,front,back,to:record.item.recipients[f.recipient_index],from:record.item.returnAddress,prepared:true,liveEvent:order.mode==='LIVE'&&Boolean(item.eventDesign)});
 await query("UPDATE keepsakes_fulfillments SET provider_order_id=$2,status='SUBMITTED',lease_until=NULL,submitted_at=now(),tracking=$3,next_attempt_at=now()+interval '15 minutes',updated_at=now() WHERE id=$1",[f.id,result.id,JSON.stringify([{providerStatus:result.status,expectedDelivery:result.expected_delivery_date,mailingDate:result.send_date}])]);
 await query("UPDATE keepsakes_postcard_proofs SET dispatch_state='SENT',submitted_at=now(),submitted_fingerprint=$2 WHERE fulfillment_id=$1",[f.id,fingerprint]);
 }catch(error){await query("UPDATE keepsakes_postcard_proofs SET dispatch_state=$2 WHERE fulfillment_id=$1",[f.id,error.details?.outcomeUnknown?'UNKNOWN':'REJECTED']);throw error;}

}
async function fulfillDigital(f,order,item){
 for(const asset of item.assets){
  const media=(await query('SELECT * FROM gallery_media WHERE id=$1 AND checksum=$2',[asset.mediaId,asset.checksum])).rows[0];
  if(!media)throw fail('The purchased original is unavailable.');await verifiedGalleryBytes(media);
  await query('INSERT INTO keepsakes_entitlements(order_id,media_id,checksum) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[order.id,media.id,media.checksum]);
 }
 await query("UPDATE keepsakes_fulfillments SET status='COMPLETE',lease_until=NULL,updated_at=now() WHERE id=$1",[f.id]);
}
async function reconcileKeepsakesPayment(order){
 const calculations=order.snapshot.taxCalculations?.length?order.snapshot.taxCalculations:order.snapshot.taxCalculationId?[{id:order.snapshot.taxCalculationId}]:[];
 const recorded=order.tax_transactions||[];
 for(const [index,calculation]of calculations.entries())if(!recorded.some(t=>t.index===index)&&!(index===0&&order.tax_transaction_id&&!order.snapshot.taxCalculations?.length)){
  const suffix=index?`:${index}`:'',tax=await keepsakesStripe('tax/transactions/create_from_calculation',{calculation:calculation.id,reference:`keepsakes:${order.id}${suffix}`},`keepsakes-tax:${order.id}${suffix}`);
  if(!tax.id)throw fail('Stripe tax recording requires review.');recorded.push({index,id:tax.id});
  await query('UPDATE keepsakes_orders SET tax_transaction_id=$2,tax_transactions=$3 WHERE id=$1',[order.id,recorded[0].id,JSON.stringify(recorded)]);
 }
 // Fees remain explicitly unknown until a settled balance transaction exists.
 if(order.stripe_fee_cents===null){
  const intent=await keepsakesStripe(`payment_intents/${encodeURIComponent(order.stripe_payment_intent)}?expand[]=latest_charge.balance_transaction`);
  const balance=intent.latest_charge?.balance_transaction;
  if(balance&&typeof balance==='object'&&balance.currency==='usd'&&Number.isSafeInteger(balance.fee))await query('UPDATE keepsakes_orders SET stripe_fee_cents=$2 WHERE id=$1',[order.id,balance.fee]);
 }
}
export async function processKeepsakesQueue({limit=5}={}){
 if(!keepsakesEnabled()||process.env.KEEPSAKES_FULFILLMENT_ENABLED!=='true')return [];
 if(!(await query("SELECT to_regclass('keepsakes_fulfillments') table_name")).rows[0].table_name||!(await query("SELECT to_regclass('keepsakes_postcard_proofs') table_name")).rows[0].table_name)return [];
 await query("UPDATE keepsakes_fulfillments SET status='REQUIRES_REVIEW',last_error='Worker lease expired; reconcile before retry.',lease_until=NULL WHERE status='PROCESSING' AND lease_until<now() AND order_id IN(SELECT id FROM keepsakes_orders WHERE mode=$1)",[keepsakesMode()]);
 const results=[];
 for(let n=0;n<Math.min(limit,10);n++){
  const f=await transaction(async()=>{
   const row=(await query(`SELECT f.* FROM keepsakes_fulfillments f JOIN keepsakes_orders o ON o.id=f.order_id
   WHERE o.mode='${keepsakesMode()}' AND f.status IN('QUEUED','AWAITING_ARTWORK_PREPARATION','RETRY','SUBMITTED','SHIPPED') AND (f.provider IN('PRODIGI','LOB','WHCC') OR f.status IN('QUEUED','RETRY')) AND f.next_attempt_at<=now() AND o.paid_at IS NOT NULL AND (o.refunded_cents=0 OR (o.item_refunds_managed AND o.refunded_cents<o.total_cents)) AND o.status NOT IN('CANCELLED','REFUNDED','REFUND_PENDING')
   ORDER BY f.next_attempt_at FOR UPDATE OF f SKIP LOCKED LIMIT 1`)).rows[0];
   if(!row)return null;
   return (await query("UPDATE keepsakes_fulfillments SET status='PROCESSING',attempts=attempts+1,lease_until=now()+interval '5 minutes',updated_at=now() WHERE id=$1 RETURNING *",[row.id])).rows[0];
  });if(!f)break;
  try{await withKeepsakesOrderLock(f.order_id,async()=>{
   if(!keepsakesProviderAllowed(f.provider))throw fail('This supplier is not enabled for live fulfillment.');
   const order=(await query('SELECT * FROM keepsakes_orders WHERE id=$1',[f.order_id])).rows[0];order.snapshot=keepsakesSnapshot(order.snapshot);
   const item=order.snapshot.items[f.item_index],contact=decryptSecretJson(order.contact_ciphertext);
   if(!order.paid_at||refundedOrderHold(order)||['CANCELLED','REFUNDED','REFUND_PENDING'].includes(order.status))return;
   const allOrderJobs=(await query('SELECT status FROM keepsakes_fulfillments WHERE order_id=$1',[order.id])).rows;if(orderHasGlobalHold(order,allOrderJobs)){await query("UPDATE keepsakes_fulfillments SET status='REQUIRES_REVIEW',last_error='Resolve the order payment hold before fulfillment.',lease_until=NULL WHERE id=$1 AND status='PROCESSING'",[f.id]);return;}
   const currentJob=(await query('SELECT status FROM keepsakes_fulfillments WHERE id=$1',[f.id])).rows[0];if(currentJob?.status!=='PROCESSING'||!remainingItemUnits(item))return;
   await reconcileKeepsakesPayment(order);
   if(f.provider==='DIGITAL')await transaction(()=>fulfillDigital(f,order,item));
   else if(f.provider==='PRODIGI')await fulfillProdigi(f,order,item,contact);
   else if(f.provider==='LOB')await fulfillLob(f,order,item);
   else if(f.provider==='WHCC')await fulfillWhccPrint(f,order,item,contact);
   else if(f.provider==='DIGITAL_EDIT')await query("UPDATE keepsakes_fulfillments SET status='EDITING',lease_until=NULL,updated_at=now() WHERE id=$1",[f.id]);
   else if(f.provider==='IN_HOUSE'){await savedArtwork(f,item);await query("UPDATE keepsakes_fulfillments SET status='AWAITING_PRODUCTION',lease_until=NULL,updated_at=now() WHERE id=$1",[f.id]);}
   else throw fail('Unknown fulfillment provider.');
   await query("UPDATE keepsakes_fulfillments SET last_error=NULL WHERE id=$1 AND status NOT IN('RETRY','REQUIRES_REVIEW','FAILED')",[f.id]);
   await query('INSERT INTO keepsakes_events(order_id,action,details) VALUES($1,$2,$3)',[order.id,'fulfillment_reconciled',JSON.stringify({fulfillmentId:f.id,provider:f.provider})]);
   results.push({id:f.id,status:'PROCESSED'});
   });
  }catch(error){
   await query("UPDATE keepsakes_fulfillments f SET status='REQUIRES_REVIEW',lease_until=NULL,last_error=$2,updated_at=now() WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM keepsakes_orders o WHERE o.id=f.order_id AND ((o.refunded_cents>0 AND (NOT o.item_refunds_managed OR o.refunded_cents>=o.total_cents)) OR o.status IN('CANCELLED','REFUNDED','REFUND_PENDING')))",[f.id,error.code||'KEEPSAKES_FULFILLMENT_ERROR']);
   await query("UPDATE keepsakes_orders SET status='REQUIRES_REVIEW',last_error=$2,updated_at=now() WHERE id=$1 AND (refunded_cents=0 OR (item_refunds_managed AND refunded_cents<total_cents)) AND status NOT IN('CANCELLED','REFUNDED','REFUND_PENDING')",[f.order_id,error.code||'KEEPSAKES_FULFILLMENT_ERROR']);
   results.push({id:f.id,status:'REQUIRES_REVIEW'});
  }
 }
 const pending=(await query(`SELECT id FROM keepsakes_orders WHERE mode='${keepsakesMode()}' AND paid_at IS NOT NULL AND (refunded_cents=0 OR (item_refunds_managed AND refunded_cents<total_cents)) AND status IN('PAID','FULFILLING','FULFILLED','REQUIRES_REVIEW','SHIPPED')`)).rows;
 for(const order of pending)await syncKeepsakesOrder(order.id);
 return results;
}
export async function queueKeepsakesNotification(orderId,milestone='CONFIRMATION'){
 const order=(await query("SELECT * FROM keepsakes_orders WHERE id=$1 AND (paid_at IS NOT NULL OR status IN('EXPIRED','PAYMENT_FAILED','CANCELLED'))",[orderId])).rows[0];if(!order)return;
 const terminal=['REFUNDED','EXPIRED','PAYMENT_FAILED','CANCELLED'].includes(milestone)&&order.status===milestone;
 if(!terminal&&(!['CONFIRMATION','SHIPPED','DELIVERED'].includes(milestone)||!(await query('SELECT 1 FROM keepsakes_order_milestones WHERE order_id=$1 AND kind=$2',[orderId,milestone])).rowCount))return;
 if(!terminal&&refundedOrderHold(order))return;
 const contact=decryptSecretJson(order.contact_ciphertext);
 if(!keepsakesEmailAllowed(contact.email,order.mode))return;
 const url=`${(process.env.GALLERY_PUBLIC_ORIGIN||process.env.CLIENT_ORIGIN).replace(/\/$/,'')}/keepsakes/orders/${contact.statusToken}`;
 const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100),reference=order.id.slice(0,8).toUpperCase();
 const items=(order.snapshot.items||[]).filter(i=>remainingItemUnits(i)>0).filter(i=>milestone==='CONFIRMATION'||!['SHIPPED','DELIVERED'].includes(milestone)||i.product.provider==='IN_HOUSE').map(i=>`${i.product.title} × ${remainingItemUnits(i)}`).join('\n');
 const tracking=(await query('SELECT tracking FROM keepsakes_fulfillments WHERE order_id=$1',[orderId])).rows.flatMap(r=>r.tracking||[]);
 const seen=new Set(),details=tracking.filter(t=>{if(!t.trackingNumber||seen.has(t.trackingNumber))return false;seen.add(t.trackingNumber);return true;}).map(t=>`${t.carrier}: ${t.trackingNumber}${t.trackingUrl?' · '+t.trackingUrl:''}`).join('\n');
 const subject=milestone==='CONFIRMATION'?'Your Lola Keepsakes order confirmation':milestone==='SHIPPED'?'Your Lola Keepsakes order has shipped':milestone==='DELIVERED'?'Your Lola Keepsakes order has been delivered':'Your Lola Keepsakes order update';
 const intro=milestone==='CONFIRMATION'?'Thank you! We received your payment and your keepsakes order.':milestone==='SHIPPED'?'The keepsakes listed below are on their way. Use the tracking link to follow this shipment.':milestone==='DELIVERED'?'The keepsakes listed below have been delivered.':`Your order status is ${order.status.toLowerCase().replaceAll('_',' ')}.`;
 const body=`${intro}\n\nOrder ${reference}\n${items}\n\nProducts: ${money(order.subtotal_cents)}${order.snapshot.discount?'\nDiscount ('+order.snapshot.discount.code+'): −'+money(order.snapshot.discount.cents):''}\nShipping: ${money(order.shipping_cents)}\nTax: ${money(order.tax_cents)}\nTotal: ${money(order.total_cents)}\n${milestone==='CONFIRMATION'?'':`\n${details}\n`}\nView your order: ${url}\n\n${order.mode==='TEST'?'Sandbox test order. No live payment or physical shipment.':''}`;
 const htmlBody=`${intro}\n\nOrder ${reference}\n${items}\n\nProducts: ${money(order.subtotal_cents)}${order.snapshot.discount?'\nDiscount ('+order.snapshot.discount.code+'): −'+money(order.snapshot.discount.cents):''}\nShipping: ${money(order.shipping_cents)}\nTax: ${money(order.tax_cents)}\nTotal: ${money(order.total_cents)}\n\nUse the links below to view your order or track its progress.\n\n${order.mode==='TEST'?'Sandbox test order. No live payment or physical shipment.':''}`;
 const communication=(await query(`INSERT INTO communications(type,channel,direction,subject,recipient,rendered_body,rendered_html,message_summary,status,send_mode,idempotency_key,trigger_key)
 VALUES('EMAIL','EMAIL','OUTBOUND',$1,$2,$3,$4,$3,'DRAFT','SEND_NOW',$5,'KEEPSAKES_TRANSACTIONAL')
 ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE SET idempotency_key=EXCLUDED.idempotency_key RETURNING id,status`,[subject,contact.email,body,brandedEmailHtml(htmlBody,{ctaLabel:'View order',ctaUrl:url,secondaryCta:{label:'Track order',url:url+'#tracking'},hideCopyLinks:true}),`keepsakes:${order.id}:${milestone}`])).rows[0];
 if(['DRAFT','FAILED'].includes(communication.status))return (await sendCommunication(communication.id)).communication;
 return communication;
}
async function notifyDigitalEditingTeam(){
 if(keepsakesMode()!=='LIVE'||process.env.PRODUCTION_EMAIL_ENABLED!=='true')return;
 const recipient='info@thelolabooth.com';
 const {rows}=await query(`SELECT o.id, array_agg(o.snapshot->'items'->f.item_index->'product'->>'title' ORDER BY f.item_index) AS titles
  FROM keepsakes_orders o JOIN keepsakes_fulfillments f ON f.order_id=o.id
  LEFT JOIN communications c ON c.idempotency_key='keepsakes:'||o.id::text||':EDITING_TEAM'
  WHERE o.mode='LIVE' AND o.paid_at IS NOT NULL AND o.refunded_cents=0
   AND o.status NOT IN('CANCELLED','REFUND_PENDING','REFUNDED','REQUIRES_REVIEW')
   AND f.provider='DIGITAL_EDIT' AND f.status='EDITING'
   AND (c.id IS NULL OR (c.status IN ('DRAFT','FAILED') AND c.failure_code IS DISTINCT FROM 'DELIVERY_OUTCOME_UNKNOWN'))
  GROUP BY o.id ORDER BY o.paid_at LIMIT 10`);
 for(const order of rows){
  const reference=order.id.slice(0,8).toUpperCase();
  const subject=`Digital keepsake ready for editing · #${reference}`;
  const body=`Payment was received for order #${reference}.\n\n${order.titles.join('\n')}\n\nOpen the order in Production Admin to download the selected sources and upload the finished edits.`;
  const url=`https://admin.thelolabooth.com/sales/keepsakes?tab=orders&order=${order.id}`;
  try{
   const {rows:[message]}=await query(`INSERT INTO communications(type,channel,direction,subject,recipient,rendered_body,rendered_html,message_summary,status,send_mode,idempotency_key,trigger_key)
    VALUES('EMAIL','EMAIL','OUTBOUND',$1,$2,$3,$4,$3,'DRAFT','SEND_NOW',$5,'KEEPSAKES_TRANSACTIONAL')
    ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE SET idempotency_key=EXCLUDED.idempotency_key
    RETURNING id,status,failure_code`,[subject,recipient,body,brandedEmailHtml(body,{ctaLabel:'Open editing order',ctaUrl:url,hideCopyLinks:true}),`keepsakes:${order.id}:EDITING_TEAM`]);
   if(['DRAFT','FAILED'].includes(message.status)&&message.failure_code!=='DELIVERY_OUTCOME_UNKNOWN')await sendCommunication(message.id);
  }catch(error){
   await query("INSERT INTO keepsakes_events(order_id,action,provider_event_id,details) VALUES($1,'notification_requires_review',$2,$3) ON CONFLICT DO NOTHING",
    [order.id,`notification-review:${order.id}:EDITING_TEAM`,JSON.stringify({code:error.code||'NOTIFICATION_ERROR'})]);
  }
 }
}

export async function processKeepsakesNotifications(){
 if(!keepsakesEnabled()||process.env.KEEPSAKES_FULFILLMENT_ENABLED!=='true'||(keepsakesMode()==='TEST'?!process.env.KEEPSAKES_TEST_EMAIL_ALLOWLIST:process.env.KEEPSAKES_LIVE_EMAILS_ENABLED!=='true'))return [];
 if(!(await query("SELECT to_regclass('keepsakes_orders') table_name")).rows[0].table_name)return [];
 await notifyDigitalEditingTeam();
 // Catch up paid orders that predate milestone support; derive physical states
 // from actual fulfillment jobs, rather than guessing from an order label.
 for(const order of (await query(`SELECT id FROM keepsakes_orders WHERE mode='${keepsakesMode()}' AND paid_at IS NOT NULL AND (refunded_cents=0 OR (item_refunds_managed AND refunded_cents<total_cents)) AND status NOT IN('CANCELLED','REFUND_PENDING','REFUNDED') AND NOT EXISTS(SELECT 1 FROM keepsakes_order_milestones m WHERE m.order_id=keepsakes_orders.id AND m.kind='CONFIRMATION') ORDER BY created_at LIMIT 100`)).rows)await syncKeepsakesOrder(order.id);
 const milestones=(await query(`SELECT m.order_id,m.kind FROM keepsakes_order_milestones m JOIN keepsakes_orders o ON o.id=m.order_id
 LEFT JOIN communications c ON c.idempotency_key='keepsakes:'||m.order_id::text||':'||m.kind
 WHERE o.mode='${keepsakesMode()}' AND (o.refunded_cents=0 OR (o.item_refunds_managed AND o.refunded_cents<o.total_cents)) AND o.status NOT IN('CANCELLED','REFUND_PENDING','REFUNDED')
 AND (c.id IS NULL OR (c.status IN('DRAFT','FAILED') AND c.failure_code IS DISTINCT FROM 'DELIVERY_OUTCOME_UNKNOWN'))
 ORDER BY m.created_at,m.order_id,CASE m.kind WHEN 'CONFIRMATION' THEN 0 WHEN 'SHIPPED' THEN 1 ELSE 2 END LIMIT 300`)).rows,results=[];
 const blockedOrders=new Set();
 const terminal=(await query(`SELECT o.id AS order_id,o.status AS kind FROM keepsakes_orders o LEFT JOIN communications c ON c.idempotency_key='keepsakes:'||o.id::text||':'||o.status WHERE o.mode='${keepsakesMode()}' AND o.status IN('REFUNDED','EXPIRED','PAYMENT_FAILED','CANCELLED') AND (c.id IS NULL OR (c.status IN('DRAFT','FAILED') AND c.failure_code IS DISTINCT FROM 'DELIVERY_OUTCOME_UNKNOWN')) ORDER BY o.updated_at LIMIT 100`)).rows;
 for(const m of [...milestones,...terminal]){if(blockedOrders.has(m.order_id))continue;
  const previous=m.kind==='SHIPPED'?'CONFIRMATION':m.kind==='DELIVERED'?'SHIPPED':null;
  if(previous&&!(await query("SELECT 1 FROM communications WHERE idempotency_key=$1 AND status IN('SENT_TO_PROVIDER','DELIVERED')",[`keepsakes:${m.order_id}:${previous}`])).rowCount)continue;
  try{const sent=await queueKeepsakesNotification(m.order_id,m.kind);if(sent){results.push({id:m.order_id,milestone:m.kind,status:sent.status});if(!['SENT_TO_PROVIDER','DELIVERED'].includes(sent.status))blockedOrders.add(m.order_id);}if(results.length>=10)break;}
  catch(error){blockedOrders.add(m.order_id);await query("INSERT INTO keepsakes_events(order_id,action,provider_event_id,details) VALUES($1,'notification_requires_review',$2,$3) ON CONFLICT DO NOTHING",[m.order_id,`notification-review:${m.order_id}:${m.kind}`,JSON.stringify({code:error.code||'NOTIFICATION_ERROR'})]);}
 }await queueKeepsakesItemNotifications();return results;
}

export async function queueKeepsakesItemNotifications(){
 const rows=(await query(`SELECT f.id,f.order_id,f.provider,f.status FROM keepsakes_fulfillments f JOIN keepsakes_orders o ON o.id=f.order_id WHERE o.mode='${keepsakesMode()}' AND o.paid_at IS NOT NULL AND (o.refunded_cents=0 OR (o.item_refunds_managed AND o.refunded_cents<o.total_cents)) AND o.status NOT IN('CANCELLED','REFUND_PENDING','REFUNDED') AND ((f.provider IN('DIGITAL','DIGITAL_EDIT') AND f.status='COMPLETE') OR (f.provider NOT IN('DIGITAL','DIGITAL_EDIT','IN_HOUSE') AND f.status IN('SUBMITTED','COMPLETE'))) AND EXISTS(SELECT 1 FROM communications c WHERE c.idempotency_key='keepsakes:'||o.id::text||':CONFIRMATION' AND c.status IN('SENT_TO_PROVIDER','DELIVERED')) AND NOT EXISTS(SELECT 1 FROM keepsakes_item_notices n WHERE n.fulfillment_id=f.id AND n.kind=CASE WHEN f.provider IN('DIGITAL','DIGITAL_EDIT') THEN 'DIGITAL_READY' WHEN f.status='COMPLETE' THEN 'INTEGRATION_DELIVERED' ELSE 'INTEGRATION_SUBMITTED' END) ORDER BY f.updated_at LIMIT 50`)).rows;
 for(const f of rows){
 const kinds=['DIGITAL','DIGITAL_EDIT'].includes(f.provider)?['DIGITAL_READY']:f.status==='COMPLETE'?['INTEGRATION_SUBMITTED','INTEGRATION_DELIVERED']:['INTEGRATION_SUBMITTED'];
 for(const kind of kinds){
 if((await query('SELECT 1 FROM keepsakes_item_notices WHERE fulfillment_id=$1 AND kind=$2',[f.id,kind])).rowCount)continue;
 const order=(await query('SELECT * FROM keepsakes_orders WHERE id=$1',[f.order_id])).rows[0],item=order.snapshot.items[(await query('SELECT item_index FROM keepsakes_fulfillments WHERE id=$1',[f.id])).rows[0].item_index];
 const contact=decryptSecretJson(order.contact_ciphertext);if(!keepsakesEmailAllowed(contact.email,order.mode))continue;
 const url=`${(process.env.GALLERY_PUBLIC_ORIGIN||process.env.CLIENT_ORIGIN).replace(/\/$/,'')}/keepsakes/orders/${contact.statusToken}`;
 const title=kind==='DIGITAL_READY'?'Your edited Lola Keepsakes images are ready':kind==='INTEGRATION_DELIVERED'?'Your Lola Keepsakes item has been delivered':'Your Lola Keepsakes item is being prepared';
 const body=`${kind==='DIGITAL_READY'?'Your images are ready to download as JPEG files.':kind==='INTEGRATION_DELIVERED'?'Delivery is confirmed for this item.':'We’re preparing this keepsake for you.'}\n\n${item.product.title}\nOrder ${order.id.slice(0,8).toUpperCase()}\n\nView your order for the latest updates.\n\n${order.mode==='TEST'?'Sandbox test order.':''}`;
 const communication=(await query(`INSERT INTO communications(type,channel,direction,subject,recipient,rendered_body,rendered_html,message_summary,status,send_mode,idempotency_key,trigger_key) VALUES('EMAIL','EMAIL','OUTBOUND',$1,$2,$3,$4,$3,'DRAFT','SEND_NOW',$5,'KEEPSAKES_TRANSACTIONAL') ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE SET idempotency_key=EXCLUDED.idempotency_key RETURNING id,status,failure_code`,[title,contact.email,body+'\n'+url,brandedEmailHtml(body,{ctaLabel:kind==='DIGITAL_READY'?'Download my images':'View item progress',ctaUrl:url+(kind==='DIGITAL_READY'?'#digital':'#tracking'),hideCopyLinks:true}),`keepsakes:${order.id}:item:${f.id}:${kind}`])).rows[0];
 if(['DRAFT','FAILED'].includes(communication.status)&&communication.failure_code!=='DELIVERY_OUTCOME_UNKNOWN')await sendCommunication(communication.id);
 const fresh=(await query('SELECT status,failure_code FROM communications WHERE id=$1',[communication.id])).rows[0];if(['DRAFT','FAILED'].includes(fresh.status)&&fresh.failure_code!=='DELIVERY_OUTCOME_UNKNOWN')continue;
 await query('INSERT INTO keepsakes_item_notices(fulfillment_id,kind) VALUES($1,$2) ON CONFLICT DO NOTHING',[f.id,kind]);
 }
 }
}
