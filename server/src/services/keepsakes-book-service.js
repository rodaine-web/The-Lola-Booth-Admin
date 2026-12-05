import {keepsakesStripe} from './keepsakes-service.js';
import {quoteWhccSandboxBook,whccSandboxAddress,liveWhccBooks,whccBooksEnabled,readWhccTestEditor} from './keepsakes-whcc-editor.js';
import {galleryStorage} from './gallery-storage.js';
import {verifiedGalleryBytes} from './gallery-media-delivery.js';
import {premiumSupplierCatalogue} from './keepsakes-premium-suppliers.js';
import crypto from 'node:crypto';
import {z} from 'zod';
import {query,transaction} from '../db/pool.js';
import {AppError} from '../utils/errors.js';
import {sessionAssets} from './keepsakes-photo-access-service.js';
import {decryptSecretJson,encryptSecretJson} from './integration-secrets.js';
import {assertKeepsakesManager} from './keepsakes-admin-service.js';
import {writeAudit} from './audit-service.js';
import {startingBookPrice} from '../../../shared/keepsakes-books.js';
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const stagingBooks = whccBooksEnabled;
const eligibleBook = owner => owner?.audience==='GUEST' &&
 owner.session.scopes.every(item=>!item.direct) &&
 new Set(owner.assets.filter(asset=>asset.merchandise_eligible&&asset.kind!=='EXTRACTED_CROP').map(asset=>asset.session_id||asset.id)).size>=5;
const denied=()=>new AppError('This book is unavailable. Open your authorized photos again.',404,'BOOK_UNAVAILABLE');
async function scope(token){const value=await sessionAssets(token);if(!value.assets.length)throw denied();const audience=value.session.scopes.some(s=>s.client)?'CLIENT':'GUEST';const owner=digest(value.session.scopes.map(s=>s.client?{clientId:s.client.clientId||s.client.sessionId,eventId:s.client.eventId}:s.direct?decryptSecretJson(s.direct):s));return {...value,audience,owner};}
export async function bookVariants(token){
 const authorized=token?await scope(token):null,audience=authorized?.audience||'GUEST';
 const eligible=eligibleBook(authorized);
 const kind=stagingBooks()&&audience==='GUEST'?'BOOK':null;
 const rows=(await query("SELECT * FROM keepsakes_book_variants WHERE status<>'RETIRED' AND ($2::text IS NULL OR kind=$2) AND ($1='CLIENT' OR audience='GUEST') ORDER BY retail_cents,id",[audience,kind])).rows;
 return {audience,eligible:audience==='CLIENT'||(stagingBooks()?eligible:(authorized?.assets.filter(a=>a.merchandise_eligible).length||0)>5),startingCents:startingBookPrice(rows,audience),albumStartingCents:audience==='CLIENT'?startingBookPrice(rows,audience,'ALBUM'):null,variants:rows.map(v=>({id:v.id,label:v.label,kind:v.kind,cover:v.cover,size:v.size,retailCents:v.retail_cents,available:startingBookPrice([v],audience,v.kind)!=null,status:v.status==='ACTIVE'?'AVAILABLE':'PREPARING',specification:{pageCount:v.specification?.pageCount||null,coverReady:v.specification?.coverReady===true,layoutVerified:v.specification?.layoutVerified===true},updatedAt:v.updated_at}))};
}
const book=z.object({title:z.string().trim().max(100),photos:z.array(z.uuid()).min(1).max(60),coverPhoto:z.uuid(),copies:z.number().int().min(1).max(100),layout:z.enum(['EDITORIAL','FULL_PHOTO']).default('EDITORIAL'),orientation:z.enum(['portrait','landscape']).optional()}).strict();
const input=z.object({id:z.uuid().optional(),revision:z.number().int().positive().optional(),variantId:z.uuid(),books:z.array(book).min(1).max(50),multipleBooksConfirmed:z.boolean().default(false)}).strict();
export async function saveBookDraft(token,raw){
 const data=input.parse(raw);return transaction(async()=>{const owner=await scope(token),variant=(await query("SELECT * FROM keepsakes_book_variants WHERE id=$1 AND status<>'RETIRED' FOR SHARE",[data.variantId])).rows[0];if(!variant||(variant.audience==='CLIENT'&&owner.audience!=='CLIENT')||(variant.kind==='ALBUM'&&owner.audience!=='CLIENT'))throw denied();
 if(variant.kind==='BOOK'&&(stagingBooks()?owner.audience!=='CLIENT'&&!eligibleBook(owner):owner.audience!=='CLIENT'&&owner.assets.filter(a=>a.merchandise_eligible).length<=5))throw new AppError('Find My Image photo books need at least five eligible photographs.',422,'BOOK_COLLECTION_TOO_SMALL');
 const allowed=new Set(owner.assets.filter(a=>owner.audience==='CLIENT'||a.merchandise_eligible).map(a=>a.id)),all=data.books.flatMap(b=>b.photos);if(all.some(id=>!allowed.has(id))||new Set(all).size!==all.length)throw denied();
 if(data.books.length>1&&!data.multipleBooksConfirmed)throw new AppError('Confirm the number of books and combined price before saving.',422,'EXTRA_BOOKS_CONFIRMATION_REQUIRED');
 for(const b of data.books){if(!b.photos.includes(b.coverPhoto))throw new AppError('Choose a cover photo from this book.',422,'BOOK_COVER_INVALID');if(variant.kind==='BOOK'&&b.photos.length<5)throw new AppError('Each book needs at least five different photos.',422,'BOOK_PHOTO_LIMIT');if(variant.kind==='BOOK'&&b.photos.length>30)throw new AppError('Each book needs 5–30 different photos.',422,'BOOK_PHOTO_LIMIT');if(variant.kind==='ALBUM'&&b.photos.length>60)throw new AppError('Choose up to 60 images per album.',422,'ALBUM_PHOTO_LIMIT');}
 const price={currency:'USD',variantId:variant.id,variantUpdatedAt:variant.updated_at,unitCents:variant.retail_cents,totalCents:data.books.reduce((n,b)=>n+b.copies*variant.retail_cents,0),demo:startingBookPrice([variant],owner.audience,variant.kind)==null};
 let row;if(data.id){const existing=(await query('SELECT * FROM keepsakes_book_drafts WHERE id=$1 AND owner_hash=$2 FOR UPDATE',[data.id,owner.owner])).rows[0];if(!existing)throw denied();if((await query('SELECT 1 FROM keepsakes_book_test_payments WHERE draft_id=$1 AND revision=$2',[existing.id,existing.revision])).rowCount)throw new AppError('Checkout already started for this revision.',409,'BOOK_CHECKOUT_STARTED');if(existing.status==='ORDERED'||existing.revision!==data.revision)throw new AppError('The book changed. Reload its latest saved revision.',409,'BOOK_CHANGED');row=(await query("UPDATE keepsakes_book_drafts SET photo_session_id=$2,variant_id=$3,books=$4,revision=revision+1,proof_hash=NULL,approved_at=NULL,approved_revision=NULL,status='DRAFT',price_snapshot=$5,updated_at=now() WHERE id=$1 RETURNING *",[data.id,owner.session.id,variant.id,JSON.stringify(data.books),price])).rows[0];}else row=(await query('INSERT INTO keepsakes_book_drafts(owner_hash,photo_session_id,variant_id,audience,books,price_snapshot) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[owner.owner,owner.session.id,variant.id,owner.audience,JSON.stringify(data.books),price])).rows[0];
 await query('INSERT INTO keepsakes_book_revisions(draft_id,revision,configuration,price_snapshot) VALUES($1,$2,$3,$4)',[row.id,row.revision,{variantId:variant.id,books:data.books},price]);return publicDraft(row);
 });
}
const publicDraft=row=>({id:row.id,revision:row.revision,variantId:row.variant_id,books:row.books,price:row.price_snapshot,status:row.status,proofApprovedAt:row.approved_at});
export async function listBookDrafts(token){const owner=await scope(token);const rows=(await query('SELECT d.* FROM keepsakes_book_drafts d JOIN keepsakes_book_variants v ON v.id=d.variant_id WHERE d.owner_hash=$1 AND ($2::text IS NULL OR v.kind=$2) ORDER BY d.updated_at DESC LIMIT 50',[owner.owner,stagingBooks()&&owner.audience==='GUEST'?'BOOK':null])).rows;const allowed=new Set(owner.assets.map(a=>a.id));return {drafts:rows.filter(r=>r.books.every(b=>b.photos.every(id=>allowed.has(id)))).map(publicDraft)};}
const latestProof=`SELECT * FROM keepsakes_book_proofs WHERE draft_id=$1 AND revision=$2 ORDER BY version DESC LIMIT 1`;
const requiredStaging=()=>{if(!stagingBooks())throw denied();};

export async function uploadBookProof(draftId,revision,bytes,user){
 requiredStaging();
 assertKeepsakesManager(user);
 if(!Buffer.isBuffer(bytes)||bytes.length>10*1024*1024||bytes.subarray(0,5).toString()!=='%PDF-'){
  throw new AppError('Upload a PDF proof up to 10 MB.',422,'BOOK_PROOF_INVALID');
 }
 return transaction(async()=>{
  const {rows:[draft]}=await query('SELECT * FROM keepsakes_book_drafts WHERE id=$1 FOR UPDATE',[draftId]);
  if(!draft||draft.revision!==revision||draft.status==='ORDERED')throw denied();
  const {rows:[previous]}=await query(latestProof,[draftId,revision]);
  if(previous&&(previous.response!=='REVISION_REQUESTED'||previous.version!==1)){
   throw new AppError('A new proof requires an open revision request.',409,'BOOK_PROOF_LOCKED');
  }
  const {rows:[variant]}=await query('SELECT provider FROM keepsakes_book_variants WHERE id=$1',[draft.variant_id]);
  if(variant?.provider==='WHCC'){
   const {rows:[project]}=await query('SELECT configured_product_id FROM keepsakes_whcc_book_projects WHERE draft_id=$1 AND revision=$2',[draftId,revision]);
   if(!project||draft.books.length!==1)throw new AppError('Finish the WHCC sandbox project before uploading the proof.',409,'WHCC_PROJECT_MISSING');
   if(liveWhccBooks()){
    if((await readWhccTestEditor(draftId,user)).status!=='READY')
     throw new AppError('Finish the live WHCC project before uploading the proof.',409,'WHCC_NOT_READY');
   }else await quoteWhccSandboxBook(project.configured_product_id,draft.books[0].copies,whccSandboxAddress);
  }
  const storage=galleryStorage(), version=previous?2:1;
  const checksum=crypto.createHash('sha256').update(bytes).digest('hex');
  const key=await storage.put(bytes,'application/pdf');
  await query(`INSERT INTO keepsakes_book_proofs(draft_id,revision,version,storage_provider,storage_key,size_bytes,checksum)
   VALUES($1,$2,$3,$4,$5,$6,$7)`,[draftId,revision,version,storage.provider,key,bytes.length,checksum]);
  await query("UPDATE keepsakes_book_drafts SET proof_hash=$2,status='REQUIRES_REVIEW',approved_at=NULL,approved_revision=NULL,updated_at=now() WHERE id=$1",[draftId,checksum]);
  await writeAudit({req:{user},action:'keepsakes_book_proof_uploaded',entity:'keepsakes_book_draft',entityId:draftId,after:{revision,version}});
  return {version};
 });
}

async function ownedProof(token,draftId){
 requiredStaging();
 const owner=await scope(token);
 const {rows:[draft]}=await query('SELECT * FROM keepsakes_book_drafts WHERE id=$1 AND owner_hash=$2',[draftId,owner.owner]);
 const accessible=new Set(owner.assets.map(asset=>asset.id));
 if(!draft||draft.books.some(book=>book.photos.some(asset=>!accessible.has(asset))))throw denied();
 const {rows:[proof]}=await query(latestProof,[draftId,draft.revision]);
 return {draft,proof};
}

const checkoutAddress=z.object({
 name:z.string().trim().min(1).max(100),addr1:z.string().trim().min(1).max(100),
 city:z.string().trim().min(1).max(100),state:z.string().regex(/^[A-Z]{2}$/),
 zip:z.string().regex(/^\d{5}(?:-\d{4})?$/),
}).strict();

export async function checkoutBookDraft(token,draftId,raw){
 requiredStaging();
 if(liveWhccBooks()&&(process.env.KEEPSAKES_CHECKOUT_ENABLED!=='true'||process.env.KEEPSAKES_TAX_REVIEWED!=='true'))
  throw new AppError('Live book checkout is not enabled.',409,'BOOK_CHECKOUT_DISABLED');
 const address={...checkoutAddress.parse(raw),country:'US'};
 return transaction(async()=>{
  await query('SELECT id FROM keepsakes_book_drafts WHERE id=$1 FOR UPDATE',[draftId]);
  const {draft,proof}=await ownedProof(token,draftId);
  if(draft.status!=='APPROVED'||draft.approved_revision!==draft.revision||proof?.response!=='APPROVED'||draft.books.length!==1)
   throw new AppError('Approve the current proof before checkout.',409,'BOOK_PROOF_REQUIRED');
  const {rows:[project]}=await query('SELECT p.configured_product_id,v.kind FROM keepsakes_whcc_book_projects p JOIN keepsakes_book_drafts d ON d.id=p.draft_id JOIN keepsakes_book_variants v ON v.id=d.variant_id WHERE p.draft_id=$1 AND p.revision=$2',[draftId,draft.revision]);
  if(!project)throw new AppError('The WHCC project is unavailable.',409,'WHCC_PROJECT_MISSING');
  const {rows:[existing]}=await query('SELECT * FROM keepsakes_book_test_payments WHERE draft_id=$1 AND revision=$2',[draftId,draft.revision]);
  if(existing){
   const current=await keepsakesStripe('checkout/sessions/'+encodeURIComponent(existing.stripe_session_id));
   if(current.status==='open'&&current.livemode===liveWhccBooks())return {url:existing.checkout_url};
   throw new AppError(current.payment_status==='paid'?'Payment received.':'This checkout is no longer open.',409,'BOOK_CHECKOUT_CLOSED');
  }
  const shippingCents=await quoteWhccSandboxBook(project.configured_product_id,draft.books[0].copies,address);
  const subtotal=draft.price_snapshot.totalCents;
  if(!Number.isSafeInteger(subtotal)||subtotal<1||draft.price_snapshot.currency!=='USD')throw denied();
  const back='https://'+(liveWhccBooks()?'shop':'stagingshop')+'.thelolabooth.com/shop/products/photo-book?kind='+project.kind;
  const session=await keepsakesStripe('checkout/sessions',{
   mode:'payment',success_url:back,cancel_url:back,
   'payment_method_types[0]':'card','billing_address_collection':'required','automatic_tax[enabled]':'true',
   'metadata[lola_book]':draftId,'metadata[revision]':String(draft.revision),
   'line_items[0][quantity]':'1','line_items[0][price_data][currency]':'usd',
   'line_items[0][price_data][tax_behavior]':'exclusive',
   'line_items[0][price_data][unit_amount]':String(subtotal),
   'line_items[0][price_data][product_data][name]':'LOLA Keepsakes — approved proof',
   'shipping_address_collection[allowed_countries][0]':'US',
   'shipping_options[0][shipping_rate_data][type]':'fixed_amount',
   'shipping_options[0][shipping_rate_data][display_name]':'WHCC Economy',
   'shipping_options[0][shipping_rate_data][fixed_amount][amount]':String(shippingCents),
   'shipping_options[0][shipping_rate_data][fixed_amount][currency]':'usd',
  },'lola-book-'+(liveWhccBooks()?'live-':'test-')+draftId+'-'+draft.revision);
  if(session.livemode!==liveWhccBooks()||!(session.id||'').startsWith(liveWhccBooks()?'cs_live_':'cs_test_')||URL.parse(session.url||'')?.origin!=='https://checkout.stripe.com')
   throw new AppError('Stripe returned checkout for the wrong environment.',502,'BOOK_CHECKOUT_INVALID');
  await query('INSERT INTO keepsakes_book_test_payments VALUES($1,$2,$3,$4,$5,$6,$7)',
   [draftId,draft.revision,session.id,session.url,subtotal,shippingCents,encryptSecretJson(address)]);
  return {url:session.url};
 });
}

export async function bookProofStatus(token,draftId){
 const {draft,proof}=await ownedProof(token,draftId);
 return {revision:draft.revision,proof:proof?{version:proof.version,response:proof.response,revisionNote:proof.revision_note}:null};
}

export async function downloadBookProof(token,draftId,version){
 const {proof}=await ownedProof(token,draftId);
 if(!proof||proof.version!==version)throw denied();
 return verifiedGalleryBytes(proof,async()=>{
  const {proof:current}=await ownedProof(token,draftId);
  if(!current||current.version!==version||current.checksum!==proof.checksum)throw denied();
 });
}

export async function respondToBookProof(token,draftId,raw){
 const input=z.object({revision:z.number().int().positive(),version:z.number().int().min(1).max(2),decision:z.enum(['APPROVED','REVISION_REQUESTED']),note:z.string().trim().max(1500).optional()}).strict().parse(raw);
 if(input.decision==='REVISION_REQUESTED'&&(input.version!==1||!input.note))throw new AppError('Add a note for the included revision.',422,'BOOK_REVISION_UNAVAILABLE');
 return transaction(async()=>{
  await query('SELECT id FROM keepsakes_book_drafts WHERE id=$1 FOR UPDATE',[draftId]);
  const {draft,proof}=await ownedProof(token,draftId);
  const beforeCheckout=input.decision==='REVISION_REQUESTED'&&draft.status==='APPROVED'&&proof?.response==='APPROVED'&&
   !(await query('SELECT 1 FROM keepsakes_book_test_payments WHERE draft_id=$1 AND revision=$2',[draftId,draft.revision])).rowCount;
  const awaitingResponse=draft.status==='REQUIRES_REVIEW'&&!proof?.response;
  if((!awaitingResponse&&!beforeCheckout)||!proof||draft.revision!==input.revision||proof.version!==input.version){
   throw new AppError('This proof changed. Reload the latest proof to continue.',409,'BOOK_PROOF_CHANGED');
  }
  await query('UPDATE keepsakes_book_proofs SET response=$4,revision_note=$5,responded_at=now() WHERE draft_id=$1 AND revision=$2 AND version=$3',
   [draftId,input.revision,input.version,input.decision,input.decision==='REVISION_REQUESTED'?input.note:null]);
  if(input.decision==='APPROVED')await query("UPDATE keepsakes_book_drafts SET status='APPROVED',approved_revision=revision,approved_at=now(),updated_at=now() WHERE id=$1",[draftId]);
  if(beforeCheckout)await query("UPDATE keepsakes_book_drafts SET status='REQUIRES_REVIEW',approved_revision=NULL,approved_at=NULL,updated_at=now() WHERE id=$1",[draftId]);
  return {saved:true};
 });
}

export async function bookPageArtwork(token,albumId,orientation){
 const owner=await scope(token);
 if ((owner.audience!=='CLIENT'&&!eligibleBook(owner)) ||
     !owner.assets.some(asset=>asset.albumId===albumId&&(owner.audience==='CLIENT'||asset.merchandise_eligible))) throw denied();
 if (process.env.APP_ENV!=='staging') throw denied();
 const {rows:[layout]}=await query(`SELECT artwork FROM keepsakes_event_layouts
   WHERE album_id=$1 AND (variant=$2 OR left(variant,length($2)+1)=$2||'~') AND approved_at IS NOT NULL
   ORDER BY approved_at DESC LIMIT 1`,[albumId,`shared-print:${orientation}`]);
 return layout?.artwork;
}
export async function bookAdmin(user){assertKeepsakesManager(user);return {workflowEnabled:whccBooksEnabled(),live:liveWhccBooks(),variants:(await query('SELECT * FROM keepsakes_book_variants ORDER BY retail_cents,id')).rows,drafts:(await query(`SELECT d.id,d.variant_id,d.audience,d.status,d.books,d.revision,(SELECT jsonb_build_object('version',p.version,'response',p.response,'note',p.revision_note) FROM keepsakes_book_proofs p WHERE p.draft_id=d.id AND p.revision=d.revision ORDER BY p.version DESC LIMIT 1) AS proof,d.approved_revision,d.approved_at,d.production_status,d.price_snapshot,d.updated_at,v.label FROM keepsakes_book_drafts d JOIN keepsakes_book_variants v ON v.id=d.variant_id ORDER BY d.updated_at DESC LIMIT 300`)).rows,credentials:{whcc:Boolean(liveWhccBooks()?process.env.WHCC_PRODUCTION_API_KEY:process.env.WHCC_TEST_API_KEY),gelato:Boolean(process.env.GELATO_API_KEY)},supplierSafety:{whcc:liveWhccBooks()?'LIVE':'TEST_HOST_ONLY',gelato:'CATALOGUE_ONLY_ACCOUNT_UNCONFIRMED',orderSubmissionEnabled:whccBooksEnabled()},workflow:'WHCC requires its hosted Album Editor. Supplier-validated configuration and final proof are required before checkout.'};}
export async function updateBookPrice(id,raw,user){assertKeepsakesManager(user);const data=z.object({retailCents:z.number().int().min(1).max(1000000),reason:z.string().trim().min(10).max(1000)}).strict().parse(raw);return transaction(async()=>{const result=await query('UPDATE keepsakes_book_variants SET retail_cents=$2,updated_at=now() WHERE id=$1 RETURNING id',[id,data.retailCents]);if(!result.rowCount)throw denied();await writeAudit({req:{user},action:'keepsakes_book_price_updated',entity:'keepsakes_book_variant',entityId:id,after:data});return {saved:true};});}

export async function verifyBookMapping(id,raw,user,{request=fetch}={}){
 assertKeepsakesManager(user);const input=z.object({providerProductId:z.string().min(1).max(400),pageCount:z.number().int().min(1).max(1000).optional(),size:z.string().max(30).optional(),coverType:z.string().max(100).optional(),coverMaterial:z.string().max(100).optional(),reason:z.string().trim().min(10).max(1000)}).strict().parse(raw);
 const row=(await query('SELECT * FROM keepsakes_book_variants WHERE id=$1',[id])).rows[0];if(!row)throw denied();
 const product=(await premiumSupplierCatalogue(row.provider,{product:input.providerProductId},user,{request})).data;let specification,evidence,cost=null;
 if(row.provider==='GELATO'){
  const prefix=row.cover==='Softcover'?'photobooks-softcover_':'photobooks-hardcover_';
  if(!product.productUid?.startsWith(prefix)||product.productUid!==input.providerProductId||product.attributes?.ProductStatus!=='activated'||!product.supportedCountries?.includes('US')||!product.validPageCounts?.includes(input.pageCount))throw new AppError('Choose the matching supported US book cover and a page count returned by its catalogue.',422,'BOOK_MAPPING_UNSUPPORTED');
  const results=await Promise.all([premiumSupplierCatalogue('GELATO',{product:input.providerProductId,operation:'PRICES',pageCount:input.pageCount},user,{request}),premiumSupplierCatalogue('GELATO',{product:input.providerProductId,operation:'COVER',pageCount:input.pageCount},user,{request})]);const [prices,cover]=results.map(result=>result.data);
  const price=Array.isArray(prices)?prices.find(p=>p.country==='US'&&p.currency==='USD'&&p.quantity===1&&p.pageCount===input.pageCount):null;
  if(!price||!Number.isFinite(price.price)||price.price<=0||!cover.spineSize||!cover.contentFrontSize||!cover.contentBackSize||cover.measureUnit!=='mm')throw new AppError('Verified US cost and cover dimensions are required for this book configuration.',409,'BOOK_SPECIFICATION_UNVERIFIED');
  cost=Math.round(price.price*100);specification={pageCount:input.pageCount,coverReady:true,layoutVerified:false,size:product.attributes.UnifiedPaperFormat,dimensions:cover,selections:{productUid:product.productUid,pageCount:input.pageCount},blockers:['Validate the exact interior/cover PDF page convention against the supplier template.','Create and approve the final print proof before checkout.']};evidence={checkedAt:new Date().toISOString(),product,price,cover,source:'https://dashboard.gelato.com/docs/products/product/get/'};
 }else{
  const expectedProduct=row.kind==='ALBUM'?'album':'hardcover-book';
  if(input.providerProductId!==expectedProduct||product.ref!==expectedProduct||product.completion!=='editor')throw new AppError('Choose the matching WHCC product with hosted editor support.',422,'BOOK_MAPPING_UNSUPPORTED');
  const fields=product.configuration?.fields||[],enabled=(field,value)=>fields.find(f=>f.field===field)?.values?.some(v=>v.id===value&&v.enabled===true);
  if(input.size!==String(row.size||'').replaceAll('×','x')||!enabled('size',input.size)||!enabled('cover_type',input.coverType)||(input.coverType==='material_cover'&&!enabled('cover_material',input.coverMaterial)))throw new AppError('Select an enabled album size and supported cover construction.',422,'BOOK_MAPPING_UNSUPPORTED');
  specification={size:input.size,coverReady:true,layoutVerified:false,editorRequired:true,selections:{size:input.size,cover_type:input.coverType,...(input.coverType==='material_cover'?{cover_material:input.coverMaterial}:{})},blockers:['Design and complete the hosted album editor.','Verify final spreads, proof approval and final supplier calculation before checkout.']};evidence={checkedAt:new Date().toISOString(),product,source:'https://www.whcc.com/developer/docs/guides/albums/'};
 }
 return transaction(async()=>{const current=(await query('SELECT updated_at FROM keepsakes_book_variants WHERE id=$1 FOR UPDATE',[id])).rows[0];if(String(current.updated_at)!==String(row.updated_at))throw new AppError('This variant changed. Reload it before verifying the mapping.',409,'BOOK_CHANGED');
 await query("UPDATE keepsakes_book_variants SET provider_product_id=$2,specification=$3,evidence=$4,provider_cost_cents=$5,verified_at=now(),status='DRAFT',updated_at=now() WHERE id=$1",[id,input.providerProductId,specification,evidence,cost]);
 await writeAudit({req:{user},action:'keepsakes_book_catalogue_verified',entity:'keepsakes_book_variant',entityId:id,after:{providerProductId:input.providerProductId,reason:input.reason,costCents:cost,checkoutEnabled:false}});return {saved:true,checkoutEnabled:false,blockers:specification.blockers};});
}
