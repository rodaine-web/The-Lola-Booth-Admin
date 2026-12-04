import crypto from 'node:crypto';
import {query,transaction} from '../db/pool.js';
import {env} from '../config/env.js';
import {AppError} from '../utils/errors.js';
import {resolveGalleryToken} from './private-gallery-service.js';
import {authenticateClient,consumeClientInvitation} from './client-session-service.js';
import {createPhotoHandoff,clientPhotoAccess,photoCollection} from './keepsakes-photo-access-service.js';
import {customerGalleryAccess} from './customer-gallery-service.js';
import {encryptSecretJson} from './integration-secrets.js';
import {sendEmail} from './email-service.js';
import {stagingEmailPolicy} from '../config/staging-safety.js';

const unavailable=()=>new AppError('The code is invalid or expired. Request a new code.',401,'GALLERY_ORDER_CODE_INVALID');
const digest=(id,code)=>crypto.createHmac('sha256',env.integrationSecretKey).update(`gallery-order:${id}:${code}`).digest('hex');

async function workspaceForEvent(eventId){
 const {rows:[row]}=await query(`SELECT g.id,g.client_id,c.email FROM client_workspace_grants g
  JOIN proposals p ON p.id=g.proposal_id JOIN clients c ON c.id=g.client_id
  JOIN events e ON e.id=p.event_id AND e.client_id=c.id
  JOIN contracts k ON k.id=g.signed_contract_id
  WHERE p.event_id=$1 AND g.revoked_at IS NULL AND p.deleted_at IS NULL AND c.deleted_at IS NULL
   AND e.deleted_at IS NULL AND e.sales_closed_at IS NULL AND e.status<>'CANCELLED'
   AND k.status='SIGNED' AND lower(k.signer_email)=lower(c.email)
   AND k.snapshot->>'accepted_version_id'=p.accepted_version_id::text
  ORDER BY g.created_at DESC LIMIT 1`,[eventId]);
 return row;
}

async function orderHandoff(session,eventId){
 const access=await clientPhotoAccess(session,eventId),collection=await photoCollection(access.token);
 const photos=collection.assets.filter(asset=>asset.kind!=='EXTRACTED_CROP');
 if(!photos.length)throw new AppError('This event gallery has no photos available to order.',409,'NO_ELIGIBLE_PHOTOS');
 return createPhotoHandoff(access.token,photos.map(asset=>asset.id),'SHOP');
}

export async function startGalleryBookAccess(req,galleryToken,kind,{send=sendEmail}={}){
 const gallery=await resolveGalleryToken('ALBUM',galleryToken);
 let session;
 try{session=await authenticateClient(req);}catch(error){if(error.statusCode!==401&&error.status!==401)throw error;}
 if(session){
  try{await customerGalleryAccess(session,gallery.event_id);}
  catch(error){if(![401,403,404].includes(error.statusCode||error.status))throw error;session=null;}
  if(session)return orderHandoff(session,gallery.event_id);
 }
 const owner=await workspaceForEvent(gallery.event_id);
 if(!owner)throw new AppError('This gallery needs an active Client Workspace before ordering books or albums.',409,'GALLERY_WORKSPACE_UNAVAILABLE');
 const challenge=crypto.randomUUID(),code=String(crypto.randomInt(1000000)).padStart(6,'0');
 const message={to:owner.email,subject:'Your LOLA Booth gallery verification code',body:`Your verification code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`};
 stagingEmailPolicy(message);
 await transaction(async()=>{
  await query('SELECT id FROM client_workspace_grants WHERE id=$1 FOR NO KEY UPDATE',[owner.id]);
  const {rows:[limits]}=await query(`SELECT count(*) FILTER (WHERE created_at>now()-interval '1 minute')::int AS recent,
   count(*) FILTER (WHERE created_at>now()-interval '1 hour')::int AS hourly FROM gallery_order_codes WHERE workspace_grant_id=$1`,[owner.id]);
  if(limits.recent||limits.hourly>=5)throw new AppError('Please wait before requesting another code.',429,'GALLERY_ORDER_CODE_RATE_LIMIT');
  await query('UPDATE gallery_order_codes SET used_at=now() WHERE workspace_grant_id=$1 AND used_at IS NULL',[owner.id]);
  await query('INSERT INTO gallery_order_codes(id,gallery_grant_id,workspace_grant_id,kind,email,code_hash) VALUES($1,$2,$3,$4,$5,$6)',[challenge,gallery.id,owner.id,kind,owner.email,digest(challenge,code)]);
 });
 try{
  const result=await send(message);
  if(result.status!=='SENT'||result.deliveredExternally===false)throw new Error('Not sent');
 }catch{
  await query('UPDATE gallery_order_codes SET used_at=now() WHERE id=$1',[challenge]);
  throw new AppError('The verification email could not be sent. Try again shortly.',502,'GALLERY_ORDER_CODE_DELIVERY');
 }
 return {challenge};
}

export async function verifyGalleryBookAccess(galleryToken,kind,challenge,code){
 const gallery=await resolveGalleryToken('ALBUM',galleryToken);
 const result=await transaction(async()=>{
  const {rows:[entry]}=await query(`SELECT * FROM gallery_order_codes WHERE id=$1 AND gallery_grant_id=$2 AND kind=$3
    AND used_at IS NULL AND expires_at>now() AND attempts<5 FOR UPDATE`,[challenge,gallery.id,kind]);
  if(!entry)return null;
  await query('UPDATE gallery_order_codes SET attempts=attempts+1 WHERE id=$1',[challenge]);
  if(!crypto.timingSafeEqual(Buffer.from(entry.code_hash),Buffer.from(digest(challenge,code))))return null;
  const owner=await workspaceForEvent(gallery.event_id);
  if(!owner||owner.id!==entry.workspace_grant_id||owner.email.toLowerCase()!==entry.email.toLowerCase())return null;
  await query('UPDATE gallery_order_codes SET used_at=now() WHERE id=$1',[challenge]);
  const token=crypto.randomBytes(32).toString('hex');
  await query('INSERT INTO client_workspace_invitations(grant_id,token_hash,token_ciphertext,recipient_email) VALUES($1,$2,$3,$4)',
   [owner.id,crypto.createHash('sha256').update(token).digest('hex'),encryptSecretJson({token}),owner.email]);
  const client=await consumeClientInvitation(token);
  const {rows:[session]}=await query('SELECT * FROM client_workspace_sessions WHERE token_hash=$1',[crypto.createHash('sha256').update(client.token).digest('hex')]);
  return {...await orderHandoff(session,gallery.event_id),clientToken:client.token};
 });
 if(!result)throw unavailable();
 return result;
}
