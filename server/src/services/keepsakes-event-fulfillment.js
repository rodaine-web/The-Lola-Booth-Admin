import {eventKeepsakesEnabled,keepsakesMode} from '../../../shared/keepsakes-environment.js';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import {query,transaction} from '../db/pool.js';
import {AppError} from '../utils/errors.js';
import {assertKeepsakes,keepsakesSnapshot} from './keepsakes-service.js';
import {assertKeepsakesManager} from './keepsakes-admin-service.js';
import {lockKeepsakesOrder} from './keepsakes-order-lock.js';
import {writeAudit} from './audit-service.js';
import {galleryStorage} from './gallery-storage.js';
import {verifiedGalleryBytes} from './gallery-media-delivery.js';
import {renderEventPostcardBack} from './keepsakes-event-samples.js';
import {validatePostcardProof} from './keepsakes-postcard-proof-service.js';
import {syncKeepsakesOrder} from './keepsakes-lifecycle-service.js';

const unavailable=()=>new AppError('This event fulfillment order is unavailable.',404,'EVENT_FULFILLMENT_UNAVAILABLE');
const conflict=message=>new AppError(message,409,'EVENT_FULFILLMENT_REVIEW');
const fileInput=z.object({image:z.string().max(12_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict();
const releaseInput=z.object({confirmed:z.literal(true),revisions:z.array(z.uuid()).min(1).max(30)}).strict();
function authorize(user){
 assertKeepsakes();
 assertKeepsakesManager(user);
 if(!eventKeepsakesEnabled())throw unavailable();
}
async function heldOrder(id){
 const {rows:[order]}=await query("SELECT * FROM keepsakes_orders WHERE id=$1 AND mode=$2 AND paid_at IS NOT NULL AND refunded_cents=0 FOR UPDATE",[id,keepsakesMode()]);
 if(!order||order.status!=='REQUIRES_REVIEW'||!['Event design order held for artwork review.','Test payment confirmed. Event design order held for artwork review.'].includes(order.last_error)||
  !order.snapshot.items.some(item=>item.eventDesign)||!order.snapshot.items.every(item=>item.eventDesign?['IN_HOUSE','LOB','WHCC'].includes(item.product.provider):item.product.provider==='DIGITAL_EDIT'))throw unavailable();
 return order;
}
async function privateArtwork(bytes){
 const storage=galleryStorage();
 return {storage_key:await storage.put(bytes,'image/png'),storage_provider:storage.provider,mime_type:'image/png',
  checksum:createHash('sha256').update(bytes).digest('hex'),size_bytes:bytes.length};
}
export async function normalizeEventFront(bytes,item){
 let metadata,buffer;
 try{
  const image=sharp(bytes,{limitInputPixels:30_000_000});
  metadata=await image.metadata();
  if(!['png','jpeg'].includes(metadata.format)||(metadata.pages||1)!==1||metadata.orientation&&metadata.orientation!==1)throw new Error();
  const spec=item.product.provider==='LOB'?{widthPx:1875,heightPx:1275}:item.variant.printSpec;
  if(spec&&(metadata.width!==spec.widthPx||metadata.height!==spec.heightPx)){
   throw conflict(`Upload print artwork at ${spec.widthPx} × ${spec.heightPx} pixels.`);
  }
  buffer=await image.flatten({background:'#ffffff'}).toColourspace('srgb').withMetadata({density:spec?.dpi||300}).png().toBuffer();
 }catch(error){
  if(error instanceof AppError)throw error;
  throw conflict('Upload an upright print-ready PNG or JPEG.');
 }
 if(buffer.length>18*1024*1024)throw conflict('The print artwork is too large.');
 return buffer;
}
export async function saveEventFront(id,index,raw,user){
 authorize(user);
 const {image}=fileInput.parse(raw);
 return transaction(async()=>{
  await lockKeepsakesOrder(id);
  const order=await heldOrder(id),item=order.snapshot.items[index];
  if(!item?.eventDesign)throw unavailable();
  const artwork=await normalizeEventFront(Buffer.from(image,'base64'),item);
  const {rows:[draft]}=await query(`INSERT INTO keepsakes_event_fulfillment_fronts(order_id,item_index,artwork)
   VALUES($1,$2,$3) ON CONFLICT(order_id,item_index) DO UPDATE
   SET artwork=excluded.artwork,revision=gen_random_uuid() RETURNING revision`,[id,index,artwork]);
  await writeAudit({req:{user},action:'keepsakes_event_front_uploaded',entity:'keepsakes_order',entityId:id,after:{index,revision:draft.revision}});
  return draft;
 });
}
export async function getEventFront(id,index,user){
 authorize(user);
 const {rows:[row]}=await query(`SELECT f.artwork FROM keepsakes_event_fulfillment_fronts f JOIN keepsakes_orders o ON o.id=f.order_id
  WHERE f.order_id=$1 AND f.item_index=$2 AND o.mode=$3 AND o.paid_at IS NOT NULL AND o.refunded_cents=0
   AND o.status NOT IN('CANCELLED','REFUNDED','REFUND_PENDING')`,[id,index,keepsakesMode()]);
 if(!row)throw unavailable();
 return row.artwork;
}
export async function eventCapture(id,index,position,user){
 authorize(user);
 const {rows:[row]}=await query("SELECT snapshot FROM keepsakes_orders WHERE id=$1 AND mode=$2 AND paid_at IS NOT NULL AND refunded_cents=0 AND status NOT IN('CANCELLED','REFUNDED','REFUND_PENDING')",[id,keepsakesMode()]);
 const item=row?.snapshot.items[index],asset=item?.eventDesign&&item.assets[position];
 if(!asset)throw unavailable();
 const {rows:[source]}=await query("SELECT * FROM gallery_media WHERE id=$1 AND album_id=$2 AND checksum=$3 AND status<>'ARCHIVED'",[asset.mediaId,item.eventDesign.album_id,asset.checksum]);
 if(!source)throw unavailable();
 return {bytes:await verifiedGalleryBytes(source,async()=>{},{maxBytes:20*1024*1024}),mime:source.mime_type};
}
export async function releaseEventOrder(id,raw,user){
 authorize(user);
 const input=releaseInput.parse(raw);
 return transaction(async()=>{
  await lockKeepsakesOrder(id);
  const order=await heldOrder(id),items=keepsakesSnapshot(order.snapshot).items;
  const {rows:fronts}=await query('SELECT item_index,revision,artwork FROM keepsakes_event_fulfillment_fronts WHERE order_id=$1 ORDER BY item_index',[id]);
  const printIndices=items.flatMap((item,index)=>item.eventDesign?[index]:[]);
  if(fronts.length!==printIndices.length||input.revisions.length!==printIndices.length||fronts.some((front,index)=>front.item_index!==printIndices[index]||front.revision!==input.revisions[index])){
   throw conflict('Upload and review the current front artwork for every item before releasing the order.');
  }
  const stockNeeded=new Map();
  for(const item of items.filter(item=>item.product.provider==='IN_HOUSE')){
   stockNeeded.set(item.product.id,(stockNeeded.get(item.product.id)||0)+item.units);
  }
  const {rows:stock}=await query('SELECT id,active,verified,operational_config FROM keepsakes_products WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[...stockNeeded.keys()]]);
  for(const [productId,units] of stockNeeded){
   const product=stock.find(row=>row.id===productId),config=product?.operational_config;
   if(!product?.active||!product.verified||!config?.productionReady||
    (config.stockUnits==null?!config.stockConfirmed:config.stockUnits<units))throw conflict('Check inventory and production capacity before releasing this order.');
   if(config.stockUnits!=null)await query(
    "UPDATE keepsakes_products SET operational_config=jsonb_set(operational_config,'{stockUnits}',to_jsonb((operational_config->>'stockUnits')::integer-$2)) WHERE id=$1",
    [productId,units]);
  }
  const jobs=[];
  for(const [index,item] of items.entries()){
   if(!item.eventDesign){
    jobs.push({index,recipientIndex:0,provider:'DIGITAL_EDIT',status:'QUEUED',artwork:[]});
    continue;
   }
   const front=fronts.find(row=>row.item_index===index).artwork;
   if(item.product.provider==='LOB'){
    if(keepsakesMode()==='TEST'&&(process.env.LOB_STAGING_TEST_ENABLED!=='true'||!process.env.LOB_TEST_API_KEY?.startsWith('test_')))throw conflict('Lob test mailing is unavailable in staging.');
    const backs=[];
    for(const [recipientIndex,recipient] of item.recipients.entries()){
     const back=await renderEventPostcardBack(item.eventDesign.album_id,{message:recipient.message,messageFont:recipient.messageFont,
      messageColor:recipient.messageColor,postcardArtworkColor:item.postcardArtworkColor});
     const approvedChecksum=item.eventPostcardBackChecksums?.[recipientIndex];
     if(approvedChecksum&&createHash('sha256').update(back).digest('hex')!==approvedChecksum)throw conflict('The postcard back changed after checkout. Review the order with the customer before releasing it.');
     await validatePostcardProof(front,back,{requireConnectQr:item.variant.backTemplate==='lola-connect-v2'});
     backs.push(await privateArtwork(back));
     jobs.push({index,recipientIndex,provider:'LOB',status:'AWAITING_ARTWORK_PREPARATION'});
    }
    order.snapshot.items[index].eventPostcardBacks=backs;
   }else if(item.product.provider==='WHCC'){
    jobs.push({index,recipientIndex:0,provider:'WHCC',status:'QUEUED'});
   }else{
    order.snapshot.items[index].inventoryReserved=true;
    jobs.push({index,recipientIndex:0,provider:'IN_HOUSE',status:'QUEUED'});
   }
   const descriptor=await privateArtwork(front);
   for(const job of jobs.filter(job=>job.index===index))job.artwork=[descriptor];
  }
  for(const job of jobs)await query(`INSERT INTO keepsakes_fulfillments(order_id,item_index,recipient_index,provider,status,artwork)
   VALUES($1,$2,$3,$4,$5,$6)`,[id,job.index,job.recipientIndex,job.provider,job.status,JSON.stringify(job.artwork)]);
  await query("UPDATE keepsakes_orders SET status='PAID',last_error=NULL,snapshot=$2,updated_at=now() WHERE id=$1",[id,JSON.stringify(order.snapshot)]);
  await writeAudit({req:{user},action:'keepsakes_event_order_released',entity:'keepsakes_order',entityId:id,after:{jobCount:jobs.length}});
  await syncKeepsakesOrder(id);
  return {released:true,jobs:jobs.length};
 });
}
