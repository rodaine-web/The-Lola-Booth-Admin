import {eventKeepsakesEnabled} from '../../../shared/keepsakes-environment.js';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {keepsakesAddress} from '../../../shared/keepsakes.js';
import {POSTCARD_FONTS,POSTCARD_COLORS} from '../../../shared/postcard-message-styles.js';
import {query,transaction} from '../db/pool.js';
import {AppError} from '../utils/errors.js';
import {encryptSecretJson} from './integration-secrets.js';
import {previewScope} from './keepsakes-event-preview.js';
import {postcardSampleBack} from './keepsakes-event-samples.js';

const postcard=z.object({
 design:z.object({
  message:z.string().max(600),
  messageFont:z.enum(POSTCARD_FONTS.map(font=>font.id)),
  messageColor:z.enum(POSTCARD_COLORS.map(color=>color.value)),
  postcardArtworkColor:z.string().regex(/^#[a-f0-9]{6}$/i),
 }).strict(),
 returnAddress:keepsakesAddress,
 recipients:z.array(keepsakesAddress).min(1).max(20),
}).strict();
const request=z.object({
 requestId:z.uuid(),
 items:z.array(z.object({
  sampleId:z.uuid(),
  revision:z.uuid(),
  captureIds:z.array(z.uuid()).min(1).max(4),
  postcard:postcard.optional(),
 }).strict()).min(1).max(20),
}).strict();
const selectionChanged=()=>new AppError('The design or available photos changed. Review this item before trying again.',409,'KEEPSAKES_SELECTION_CHANGED');

export function orderedEventCaptures(sample,captureIds,assets){
 if(captureIds.length!==sample.photo_count||new Set(captureIds).size!==captureIds.length)throw selectionChanged();
 const captures=captureIds.map(id=>assets.find(asset=>asset.id===id&&asset.albumId===sample.album_id));
 if(captures.some(asset=>!asset)||new Set(captures.map(asset=>asset.session_id||asset.id)).size!==1)throw selectionChanged();
 return captures.map(asset=>({id:asset.id,mediaId:asset.media_id,checksum:asset.checksum,label:asset.label}));
}

export async function validateEventPaymentDesign(reference,productKey,captureIds,assets,{lock=false}={}){
 if(!eventKeepsakesEnabled())throw selectionChanged();
 const {rows:[design]}=await query(`SELECT id,revision,album_id,product,orientation,photo_count,label
  FROM keepsakes_event_samples WHERE id=$1 AND revision=$2 AND product=$3 AND enabled${lock?' FOR SHARE':''}`,
  [reference.id,reference.revision,productKey]);
 if(!design)throw selectionChanged();
 orderedEventCaptures(design,captureIds,assets);
 return design;
}

export async function saveEventTestOrder(token,raw){
 if(process.env.APP_ENV!=='staging')throw selectionChanged();
 const input=request.parse(raw);
 const {assets,session}=await previewScope(token);
 const requestHash=createHash('sha256').update(JSON.stringify(input.items)).digest('hex');
 function receipt(row){
  if(row.session_id!==session.id||row.request_hash!==requestHash)throw selectionChanged();
  return {id:row.id,status:'TEST_SAVED'};
 }
 return transaction(async()=>{
  const columns='id,session_id,request_hash';
  const existing=(await query(`SELECT ${columns} FROM keepsakes_event_test_orders WHERE request_id=$1`,[input.requestId])).rows[0];
  if(existing)return receipt(existing);
  const sampleIds=[...new Set(input.items.map(item=>item.sampleId))];
  const {rows:samples}=await query(`SELECT id,revision,album_id,product,orientation,photo_count,label
   FROM keepsakes_event_samples WHERE id=ANY($1::uuid[]) AND enabled ORDER BY id FOR SHARE`,[sampleIds]);
  const items=[];
  for(const item of input.items){
   const design=samples.find(sample=>sample.id===item.sampleId&&sample.revision===item.revision);
   if(!design||Boolean(item.postcard)!==(design.product==='postcard'))throw selectionChanged();
   const captures=orderedEventCaptures(design,item.captureIds,assets);
   if(item.postcard)await postcardSampleBack(token,design.id,item.postcard.design);
   items.push({design,captures,...(item.postcard?{postcardCiphertext:encryptSecretJson(item.postcard)}:{})});
  }
  const inserted=(await query(`INSERT INTO keepsakes_event_test_orders(request_id,session_id,request_hash,snapshot)
   VALUES($1,$2,$3,$4) ON CONFLICT(request_id) DO NOTHING RETURNING ${columns}`,
   [input.requestId,session.id,requestHash,JSON.stringify({items})])).rows[0];
  if(inserted)return receipt(inserted);
  return receipt((await query(`SELECT ${columns} FROM keepsakes_event_test_orders WHERE request_id=$1`,[input.requestId])).rows[0]);
 });
}

export async function eventTestOrders(albumId){
 const {rows}=await query(`SELECT o.id,o.created_at,
  (SELECT jsonb_agg(jsonb_build_object('design',item->'design','captures',item->'captures') ORDER BY position)
   FROM jsonb_array_elements(o.snapshot->'items') WITH ORDINALITY AS line(item,position)
   WHERE item->'design'->>'album_id'=$1) AS items
  FROM keepsakes_event_test_orders o
  WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(o.snapshot->'items') item WHERE item->'design'->>'album_id'=$1)
  ORDER BY o.created_at DESC LIMIT 25`,[albumId]);
 return {orders:rows};
}
