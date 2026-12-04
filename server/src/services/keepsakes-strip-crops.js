import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import {query,transaction} from '../db/pool.js';
import {AppError} from '../utils/errors.js';
import {verifiedGalleryBytes} from './gallery-media-delivery.js';
import {galleryStorage} from './gallery-storage.js';
import {saveKeepsakesSession} from './keepsakes-admin-service.js';

const relative=z.number().min(0).max(1);
const area=z.object({x:relative,y:relative,width:relative,height:relative}).strict()
 .refine(box=>box.width>=.01&&box.height>=.01&&box.x+box.width<=1.0000001&&box.y+box.height<=1.0000001,'Draw each capture within the strip.');
const input=z.object({anchorMediaId:z.uuid(),areas:z.array(area).min(2).max(4)}).strict();
const overlaps=(a,b)=>Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1e-6&&
 Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1e-6;

export async function extractStripCaptures(bytes,areas){
 if(areas.some((box,index)=>areas.slice(0,index).some(other=>overlaps(box,other))))throw new AppError('Capture rectangles must not overlap.',422,'CAPTURE_REGIONS_OVERLAP');
 const {data,info}=await sharp(bytes,{limitInputPixels:30_000_000}).rotate().toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true});
 const regions=areas.map(box=>{
  const left=Math.floor(box.x*info.width),top=Math.floor(box.y*info.height);
  return {left,top,width:Math.min(info.width,Math.round((box.x+box.width)*info.width))-left,
   height:Math.min(info.height,Math.round((box.y+box.height)*info.height))-top};
 });
 if(regions.some(region=>region.width<32||region.height<32))throw new AppError('Draw a larger rectangle around each capture.',422,'CAPTURE_REGION_TOO_SMALL');
 return Promise.all(regions.map(region=>sharp(data,{raw:info}).extract(region).jpeg({quality:96}).toBuffer({resolveWithObject:true})));
}

export async function saveStripCaptures(albumId,raw,user){
 const {anchorMediaId,areas}=input.parse(raw);
 return transaction(async()=>{
  await query('SELECT id FROM gallery_albums WHERE id=$1 FOR UPDATE',[albumId]);
  const {rows:[source]}=await query("SELECT * FROM gallery_media WHERE id=$1 AND album_id=$2 AND status='VISIBLE' AND media_type='IMAGE' FOR SHARE",[anchorMediaId,albumId]);
  if(!source)throw new AppError('Choose a published image in this gallery.',404,'STRIP_UNAVAILABLE');
  const mapped=await query('SELECT 1 FROM gallery_photo_sessions WHERE anchor_media_id=$1 UNION ALL SELECT 1 FROM gallery_session_assets WHERE media_id=$1 LIMIT 1',[source.id]);
  if(mapped.rowCount)throw new AppError('This strip already has a source mapping. Review the linked captures in Gallery settings.',409,'STRIP_ALREADY_MAPPED');
  const images=await extractStripCaptures(await verifiedGalleryBytes(source),areas),storage=galleryStorage();
  const assets=[{mediaId:source.id,kind:'BRANDED_STRIP',label:'Complete branded strip',sortOrder:0,branded:true,merchandiseEligible:true,digitalEligible:false,included:true}];
  for(const [index,image] of images.entries()){
   const group=index+1,checksum=createHash('sha256').update(image.data).digest('hex');
   const {rows:[media]}=await query(`INSERT INTO gallery_media(album_id,storage_provider,storage_key,filename,mime_type,size_bytes,checksum,width,height,status,source_metadata)
    VALUES($1,$2,$3,$4,'image/jpeg',$5,$6,$7,$8,'HIDDEN',$9) RETURNING id`,
    [albumId,storage.provider,await storage.put(image.data,'image/jpeg'),`capture-${group}.jpg`,image.data.length,checksum,image.info.width,image.info.height,
    {extractedFrom:source.id,position:group}]);
   assets.push({mediaId:media.id,kind:'EXTRACTED_CROP',label:`Capture ${group}`,sortOrder:group,branded:true,merchandiseEligible:true,digitalEligible:false,included:false});
  }
  await saveKeepsakesSession(albumId,{anchorMediaId,sourceRef:'Admin-selected strip crops',assets},user);
  return {captureCount:images.length};
 });
}
