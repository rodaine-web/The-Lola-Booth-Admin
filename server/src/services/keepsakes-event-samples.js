import {eventKeepsakesLiveEnabled} from '../../../shared/keepsakes-environment.js';
import {keepsakesReadiness,keepsakesSettings} from './keepsakes-service.js';
import {writeAudit} from './audit-service.js';
import sharp from 'sharp';
import { z } from 'zod';
import { query, transaction } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { previewScope } from './keepsakes-event-preview.js';
import { layoutProducts } from '../../../shared/keepsakes-event-layouts.js';

const fields = 'id,album_id,product,slot,orientation,photo_count,label,enabled,revision';
const missing = () => new AppError('Product sample unavailable.',404,'NOT_FOUND');
const metadata = z.object({
 orientation:z.enum(['portrait','landscape','square']), count:z.number().int().min(1).max(4),
 label:z.string().trim().max(140), enabled:z.boolean()
}).strict();

export async function adminSamples(albumId) {
 return { samples:(await query(`SELECT ${fields} FROM keepsakes_event_samples WHERE album_id=$1 ORDER BY product,slot`,[albumId])).rows };
}

export async function galleryStoreStatus(albumId){
 const {rows:[album]}=await query('SELECT keepsakes_store_live FROM gallery_albums WHERE id=$1',[albumId]);
 return {live:album?.keepsakes_store_live===true,ready:eventKeepsakesLiveEnabled()&&keepsakesReadiness().checkout};
}

export async function setGalleryStoreLive(albumId,raw,user){
 if(process.env.APP_ENV!=='production')throw missing();
 const {live}=z.object({live:z.boolean()}).strict().parse(raw);
 return transaction(async()=>{
  await query('SELECT id FROM gallery_albums WHERE id=$1 FOR UPDATE',[albumId]);
  if(live){
   if(!eventKeepsakesLiveEnabled()||!keepsakesReadiness().checkout)throw new AppError('Live payments or Lob mailing are still being configured.',409,'EVENT_STORE_NOT_READY');
   const settings=await keepsakesSettings(albumId);
   if(!settings.enabled)throw new AppError('Enable keepsake shopping for this gallery first.',409,'EVENT_STORE_NOT_READY');
   const {rows:products}=await query(`SELECT p.provider,p.operational_config FROM keepsakes_products p
    WHERE p.id=ANY($1::uuid[]) AND p.active AND p.verified AND p.retired_at IS NULL
    AND p.tax_code ~ '^txcd_[0-9]{8}$' AND jsonb_array_length(p.variants)>0
    AND EXISTS(SELECT 1 FROM keepsakes_event_samples s WHERE s.album_id=$2 AND s.product=p.catalogue_key AND s.enabled)`,
    [settings.productIds,albumId]);
   if(!products.some(p=>p.provider==='LOB')||!products.some(p=>p.provider==='IN_HOUSE'&&p.operational_config?.productionReady&&
    (p.operational_config.stockUnits==null?p.operational_config.stockConfirmed:p.operational_config.stockUnits>0))){
    throw new AppError('Enable a postcard sample and an in-house sample with confirmed production and stock. Both products must be allowed for this gallery.',409,'EVENT_STORE_NOT_READY');
   }
  }
  await query('UPDATE gallery_albums SET keepsakes_store_live=$2 WHERE id=$1',[albumId,live]);
  await writeAudit({req:{user},action:live?'keepsakes_gallery_store_launched':'keepsakes_gallery_store_paused',entity:'gallery_album',entityId:albumId,after:{live}});
  return galleryStoreStatus(albumId);
 });
}

export async function addSample(albumId,product,raw) {
 if (!Object.hasOwn(layoutProducts,product)||['photo-book','album'].includes(product)) throw missing();
 const {image,...data}=metadata.extend({image:z.string().max(12_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).parse(raw);
 let artwork;
 try {
  const input=sharp(Buffer.from(image,'base64'),{limitInputPixels:20_000_000});
  if (!['jpeg','png','webp'].includes((await input.metadata()).format)) throw Error();
  artwork=await input.rotate().resize({width:1000,height:1000,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer();
 } catch {throw new AppError('Choose a valid JPG, PNG, or WebP up to 20 megapixels.',422,'SAMPLE_IMAGE_INVALID');}
 return transaction(async()=>{
  await query('SELECT id FROM gallery_albums WHERE id=$1 FOR UPDATE',[albumId]);
  const {rows:[sample]}=await query(`INSERT INTO keepsakes_event_samples(album_id,product,slot,orientation,photo_count,label,artwork,enabled)
   SELECT $1,$2,n,$3,$4,$5,$6,$7 FROM generate_series(1,6) n
   WHERE NOT EXISTS(SELECT 1 FROM keepsakes_event_samples WHERE album_id=$1 AND product=$2 AND slot=n)
   ORDER BY n LIMIT 1 RETURNING ${fields}`,[albumId,product,data.orientation,data.count,data.label,artwork,data.enabled]);
  if (!sample) throw new AppError('This product already has six samples. Remove one before adding another.',409,'SAMPLE_LIMIT');
  return {sample};
 });
}

export async function editSample(albumId,id,raw) {
 const {revision,...data}=metadata.extend({revision:z.uuid()}).parse(raw);
 const {rows:[sample]}=await query(`UPDATE keepsakes_event_samples SET orientation=$4,photo_count=$5,label=$6,enabled=$7,revision=gen_random_uuid()
  WHERE album_id=$1 AND id=$2 AND revision=$3 RETURNING ${fields}`,[albumId,id,revision,data.orientation,data.count,data.label,data.enabled]);
 if(!sample)throw missing();
 return {sample};
}
export async function removeSample(albumId,id,revision) {
 if (!(await query('DELETE FROM keepsakes_event_samples WHERE album_id=$1 AND id=$2 AND revision=$3',[albumId,id,revision])).rowCount) throw missing();
 return {removed:true};
}
export async function sampleImage(id,albumIds,customer=false,revision=null) {
 const {rows:[sample]}=await query('SELECT artwork FROM keepsakes_event_samples WHERE id=$1 AND album_id=ANY($2::uuid[]) AND (NOT $3 OR enabled) AND ($4::uuid IS NULL OR revision=$4)',[id,albumIds,customer,revision]);
 if(!sample)throw missing();
 return sample.artwork;
}
export async function customerSamples(token) {
 const {assets}=await previewScope(token);
 const albumIds=[...new Set(assets.map(asset=>asset.albumId))];
 const {rows}=await query(`SELECT ${fields} FROM keepsakes_event_samples WHERE album_id=ANY($1::uuid[]) AND enabled ORDER BY slot,id`,[albumIds]);
 return {options:rows.map(row=>({id:row.id,revision:row.revision,albumId:row.album_id,orientation:row.orientation,count:row.photo_count,label:row.label,
  products:[row.product],photoIds:assets.filter(asset=>asset.albumId===row.album_id).map(asset=>asset.id)}))};
}
export async function customerSampleImage(token,id) {
 const {assets}=await previewScope(token);
 return sampleImage(id,[...new Set(assets.map(asset=>asset.albumId))],true);
}

export async function postcardSampleBack(token,id,design,revision=null) {
 const {assets}=await previewScope(token);
 const albumIds=[...new Set(assets.map(asset=>asset.albumId))];
 const {rows:[sample]}=await query("SELECT album_id FROM keepsakes_event_samples WHERE id=$1 AND album_id=ANY($2::uuid[]) AND product='postcard' AND enabled AND ($3::uuid IS NULL OR revision=$3)",[id,albumIds,revision]);
 if(!sample)throw missing();
 return renderEventPostcardBack(sample.album_id,design);
}

export async function renderEventPostcardBack(albumId,design){
 const {renderKeepsakesPostcardBack}=await import('./keepsakes-lob.js');
 const {rows:[back]}=await query("SELECT id FROM gallery_postcard_back_artworks WHERE album_id=$1 AND status='APPROVED' ORDER BY version DESC LIMIT 1",[albumId]);
 if(!back){
  const {standardPostcardBack}=await import('./keepsakes-postcard-template.js');
  return renderKeepsakesPostcardBack({...design,bytes:await standardPostcardBack(),backTemplate:'lola-connect-v2'});
 }
 const {artworkMedia}=await import('./gallery-postcard-artwork-service.js');
 const {stream}=await artworkMedia(albumId,back.id);
 const chunks=[];
 let size=0;
 for await(const chunk of stream){
  size+=chunk.length;
  if(size>18*1024*1024)throw new AppError('The approved postcard back is too large.',422,'POSTCARD_BACK_SIZE');
  chunks.push(chunk);
 }
 const {rows:[product]}=await query("SELECT variants FROM keepsakes_products WHERE catalogue_key='postcard' AND provider='LOB' AND active AND retired_at IS NULL ORDER BY id LIMIT 1");
 const messageZone=product?.variants?.find(variant=>variant.messageZone)?.messageZone;
 return renderKeepsakesPostcardBack({...design,bytes:Buffer.concat(chunks),messageZone,themeApprovedArtwork:true});
}
