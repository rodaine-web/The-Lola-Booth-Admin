import {assertClientOrigin,setClientCookie} from '../services/client-session-service.js';
import {startGalleryBookAccess,verifyGalleryBookAccess} from '../services/gallery-book-access.js';
import {eventKeepsakesEnabled} from '../../../shared/keepsakes-environment.js';
import * as eventFulfillment from '../services/keepsakes-event-fulfillment.js';
import {eventTestOrders,saveEventTestOrder} from '../services/keepsakes-event-test-orders.js';
import * as eventSamples from '../services/keepsakes-event-samples.js';
import * as eventPreview from '../services/keepsakes-event-preview.js';
import {pipeline} from 'node:stream/promises';
import {artworkMedia} from '../services/gallery-postcard-artwork-service.js';
import {standardPostcardBack} from '../services/keepsakes-postcard-template.js';
import sharp from 'sharp';
import {layoutOrientations,layoutProducts,multiPhotoLayoutProducts,reusableLayoutProducts,sharedPrintLayoutProduct} from '../../../shared/keepsakes-event-layouts.js';
import {query} from '../db/pool.js';
import {verifiedGalleryBytes} from '../services/gallery-media-delivery.js';
import * as discounts from '../services/keepsakes-discount-service.js';
import * as postcardProofs from '../services/keepsakes-postcard-proof-service.js';
import * as adjustments from '../services/keepsakes-adjustment-service.js';
import * as shipping from '../services/keepsakes-shipping-service.js';
import * as guestRetrieval from '../services/guest-photo-retrieval-service.js';
import * as guestNotifications from '../services/gallery-notification-service.js';
import * as production from '../services/keepsakes-production-service.js';
import {premiumSupplierCatalogue,whccQualificationCatalogue,qualifyWhccConfiguration} from '../services/keepsakes-premium-suppliers.js';
import * as books from '../services/keepsakes-book-service.js';
import {stationProposalQuote} from '../services/keepsake-station-proposal-service.js';
import {stationPolicyAdmin,saveStationPolicy,previewStationPolicy,publishStationPolicy} from '../services/keepsake-station-policy-service.js';
import * as photoAccess from '../services/keepsakes-photo-access-service.js';
import {manualShipOrder,confirmManualDelivery} from '../services/keepsakes-manual-shipping-service.js';
import {keepsakesCoreCatalogue,saveCoreCataloguePrice,configureCoreRetail} from '../services/keepsakes-core-catalogue-service.js';
import {AppError} from '../utils/errors.js';
import {Router,raw} from 'express';
import * as editing from '../services/keepsakes-editing-service.js';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {asyncHandler} from '../utils/async-handler.js';
import {authenticate,requirePermission} from '../middleware/auth.js';
import {assertFiestaReviewAccess} from '../services/fiesta-survey-review-service.js';
import * as shop from '../services/keepsakes-service.js';
import * as admin from '../services/keepsakes-admin-service.js';
import {keepsakesSupplierArtwork} from '../services/keepsakes-fulfillment-service.js';
import {keepsakesProdigiIntegration} from '../services/keepsakes-catalogue-service.js';
import {POSTCARD_FONTS,POSTCARD_COLORS} from '../../../shared/postcard-message-styles.js';
import {keepsakesQuoteProof} from '../services/keepsakes-proof-service.js';

const id=z.uuid(),wrap=fn=>asyncHandler(async(req,res)=>res.json(await fn(req))),access='/access/:type/:token';
const noCache=(_req,res,next)=>{res.set({'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'});next();};
export const keepsakesPublicRouter=Router();
keepsakesPublicRouter.use((_req,_res,next)=>{try{shop.assertKeepsakes();next();}catch(e){next(e);}},noCache);
keepsakesPublicRouter.use(rateLimit({windowMs:60000,limit:90,standardHeaders:true,legacyHeaders:false,skip:req=>req.method==='GET'&&/^\/photos\/assets\/[\w-]+$/.test(req.path)}));
keepsakesPublicRouter.use('/photos/assets',rateLimit({windowMs:60000,limit:600,standardHeaders:true,legacyHeaders:false}));
keepsakesPublicRouter.get('/books/whcc-assets/:draftId/:revision/:assetId',asyncHandler(async(req,res)=>{
 const {whccDraftPhoto}=await import('../services/keepsakes-whcc-editor.js');
 const {bytes,mime}=await whccDraftPhoto({
  draftId:id.parse(req.params.draftId),revision:z.coerce.number().int().positive().parse(req.params.revision),
  assetId:id.parse(req.params.assetId),expires:z.coerce.number().int().positive().parse(req.query.expires),
  signature:z.string().max(43).parse(req.query.signature),
 });
 res.type(mime).send(bytes);
}));
const galleryOrderInput=z.object({token:z.string().regex(/^[A-Za-z0-9_-]{43}$/),kind:z.enum(['BOOK','ALBUM'])});
const galleryOrderLimit=rateLimit({windowMs:15*60000,limit:15,standardHeaders:true,legacyHeaders:false});
keepsakesPublicRouter.post('/books/gallery-access',galleryOrderLimit,wrap(req=>{
 assertClientOrigin(req);
 const {token,kind}=galleryOrderInput.strict().parse(req.body);
 return startGalleryBookAccess(req,token,kind);
}));
keepsakesPublicRouter.post('/books/gallery-access/verify',galleryOrderLimit,asyncHandler(async(req,res)=>{
 assertClientOrigin(req);
 const {token,kind,challenge,code}=galleryOrderInput.extend({challenge:id,code:z.string().regex(/^\d{6}$/)}).strict().parse(req.body);
 const result=await verifyGalleryBookAccess(token,kind,challenge,code);
 setClientCookie(res,result.clientToken);
 res.json({code:result.code});
}));
keepsakesPublicRouter.get('/books/variants',wrap(r=>books.bookVariants(r.get('Authorization')?photoBearer(r):null)));
keepsakesPublicRouter.get('/books/page-artwork/:albumId/:orientation',asyncHandler(async(req,res)=>{
 const artwork=await books.bookPageArtwork(photoBearer(req),id.parse(req.params.albumId),z.enum(['portrait','landscape']).parse(req.params.orientation));
 if (!artwork) return res.status(204).end();
 res.type('image/png').send(artwork);
}));
keepsakesPublicRouter.get('/books/drafts',wrap(r=>books.listBookDrafts(photoBearer(r))));
keepsakesPublicRouter.post('/books/drafts',wrap(r=>books.saveBookDraft(photoBearer(r),r.body)));
keepsakesPublicRouter.post('/books/drafts/:id/checkout',wrap(r=>books.checkoutBookDraft(photoBearer(r),id.parse(r.params.id),r.body)));
keepsakesPublicRouter.get('/books/drafts/:id/proof',wrap(r=>books.bookProofStatus(photoBearer(r),id.parse(r.params.id))));
keepsakesPublicRouter.get('/books/drafts/:id/proof/:version',asyncHandler(async(req,res)=>{
 const bytes=await books.downloadBookProof(photoBearer(req),id.parse(req.params.id),z.coerce.number().int().min(1).max(2).parse(req.params.version));
 res.attachment('Lola-Keepsake-Proof.pdf').type('application/pdf').send(bytes);
}));
keepsakesPublicRouter.post('/books/drafts/:id/proof',wrap(r=>books.respondToBookProof(photoBearer(r),id.parse(r.params.id),r.body)));
keepsakesPublicRouter.get('/catalogue',wrap(()=>keepsakesCoreCatalogue()));
const photoLookupLimit=rateLimit({windowMs:15*60000,limit:10,standardHeaders:true,legacyHeaders:false});
const photoBearer=req=>{const token=req.get('Authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1];if(!token)throw new AppError('Request a new photo access link.',401,'PHOTO_ACCESS_REQUIRED');return token;};
keepsakesPublicRouter.post('/photos/phone/inspect',photoLookupLimit,wrap(r=>guestNotifications.inspectPhoneAccess(z.string().max(100).parse(r.body.code))));
keepsakesPublicRouter.post('/photos/phone/email',photoLookupLimit,wrap(r=>guestNotifications.requestPhoneEmailVerification(z.string().max(100).parse(r.body.code),z.string().max(254).parse(r.body.email))));
keepsakesPublicRouter.post('/photos/phone/verify',photoLookupLimit,wrap(r=>guestNotifications.verifyPhoneEmail(z.string().max(100).parse(r.body.code))));
const guestRetrievalLimiter=rateLimit({windowMs:15*60000,limit:60,standardHeaders:true,legacyHeaders:false,message:{error:{message:'Please wait before trying again, or contact support.'}}});
keepsakesPublicRouter.post('/photos/phone/retrieval/start',guestRetrievalLimiter,wrap(r=>guestRetrieval.beginGuestRetrieval(z.object({phone:z.string().max(40),sessionToken:z.string().max(100).optional()}).strict().parse(r.body),{ip:r.ip})));
keepsakesPublicRouter.post('/photos/phone/retrieval/confirm',guestRetrievalLimiter,wrap(r=>guestRetrieval.confirmGuestRetrieval(z.object({challenge:z.string().max(100),sessionToken:z.string().max(100),email:z.string().max(254)}).strict().parse(r.body),{ip:r.ip})));
keepsakesPublicRouter.post('/photos/request',photoLookupLimit,wrap(r=>photoAccess.requestPhotoAccess(z.object({channel:z.enum(['EMAIL','PHONE']),value:z.string().max(254),email:z.string().max(254).optional()}).strict().parse(r.body))));
keepsakesPublicRouter.post('/photos/redeem',photoLookupLimit,wrap(r=>photoAccess.redeemPhotoAccess(z.string().max(100).parse(r.body.code))));
keepsakesPublicRouter.post('/photos/link',photoLookupLimit,wrap(r=>photoAccess.directPhotoAccess(z.enum(['photo','p','a']).parse(r.body.type),z.string().max(100).parse(r.body.token))));
keepsakesPublicRouter.post('/photos/handoff',wrap(r=>{const input=z.object({selected:z.array(id).min(1).max(1000),target:z.enum(['SHOP','GALLERY'])}).strict().parse(r.body);return photoAccess.createPhotoHandoff(photoBearer(r),input.selected,input.target);}));
keepsakesPublicRouter.post('/photos/handoff/redeem',photoLookupLimit,wrap(r=>{const input=z.object({code:z.string().max(100),target:z.enum(['SHOP','GALLERY'])}).strict().parse(r.body);return photoAccess.redeemPhotoHandoff(input.code,input.target);}));
keepsakesPublicRouter.post('/photos/commerce/event-test-orders',rateLimit({windowMs:60000,limit:8,standardHeaders:true,legacyHeaders:false}),wrap(r=>saveEventTestOrder(photoBearer(r),r.body)));
keepsakesPublicRouter.get('/photos/commerce/event-samples',wrap(r=>eventSamples.customerSamples(photoBearer(r))));
keepsakesPublicRouter.get('/photos/commerce/event-samples/:id/image',asyncHandler(async(req,res)=>{
 res.type('image/webp').send(await eventSamples.customerSampleImage(photoBearer(req),id.parse(req.params.id)));
}));
keepsakesPublicRouter.post('/photos/commerce/event-samples/:id/postcard-back',asyncHandler(async(req,res)=>{
 const design=z.object({message:z.string().max(600),messageFont:z.enum(POSTCARD_FONTS.map(f=>f.id)),messageColor:z.enum(POSTCARD_COLORS.map(c=>c.value)),postcardArtworkColor:z.string().regex(/^#[0-9a-f]{6}$/i).default('#111111')}).strict().parse(req.body);
 res.type('image/png').send(await eventSamples.postcardSampleBack(photoBearer(req),id.parse(req.params.id),design));
}));
keepsakesPublicRouter.get('/photos/commerce/event-layouts',wrap(r=>eventPreview.eventLayoutOptions(photoBearer(r))));
keepsakesPublicRouter.post('/photos/commerce/event-layouts/:revision/preview',asyncHandler(async(req,res)=>{
 const {photoIds}=z.object({photoIds:z.array(id).max(4)}).strict().parse(req.body);
 res.type('image/png').send(await eventPreview.eventLayoutPreview(photoBearer(req),id.parse(req.params.revision),photoIds));
}));
keepsakesPublicRouter.get('/photos/commerce/event-layouts/:revision/postcard-back',asyncHandler(async(req,res)=>{
 const back=await eventPreview.eventPostcardBack(photoBearer(req),id.parse(req.params.revision));
 res.type(back.mime);
 if(back.stream)await pipeline(back.stream,res);
 else res.send(back.bytes);
}));
keepsakesPublicRouter.post('/photos/commerce/postcard-preview',asyncHandler(async(req,res)=>{
 await photoAccess.sessionAssets(photoBearer(req));
 const input=z.object({message:z.string().max(600).default(''),messageFont:z.enum(POSTCARD_FONTS.map(f=>f.id)).default('serif'),messageColor:z.enum(POSTCARD_COLORS.map(c=>c.value)).default('#26221d'),postcardArtworkColor:z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#111111')}).strict().parse(req.body);
 const {standardPostcardBack}=await import('../services/keepsakes-postcard-template.js'),{renderKeepsakesPostcardBack}=await import('../services/keepsakes-lob.js');
 res.type('image/png').send(await renderKeepsakesPostcardBack({...input,bytes:await standardPostcardBack(),backTemplate:'lola-connect-v2'}));
}));
keepsakesPublicRouter.post('/photos/commerce/bulk-review',wrap(async r=>{const {reviewBulkCsv}=await import('../services/keepsakes-bulk-service.js');return reviewBulkCsv(photoBearer(r),z.string().max(500000).parse(r.body.csv));}));
keepsakesPublicRouter.post('/photos/commerce/quote',rateLimit({windowMs:60000,limit:5,standardHeaders:true,legacyHeaders:false}),wrap(r=>shop.quoteKeepsakes('session',photoBearer(r),r.body)));
keepsakesPublicRouter.post('/photos/commerce/checkout',rateLimit({windowMs:60000,limit:5,standardHeaders:true,legacyHeaders:false}),wrap(r=>shop.checkoutKeepsakes('session',photoBearer(r),id.parse(r.body.quoteId),{proofReviewed:r.body.proofReviewed===true,printApprovalVersion:r.body.printApprovalVersion})));
keepsakesPublicRouter.get('/photos/commerce/quotes/:quoteId/proofs/:itemIndex/:side/:recipientIndex',asyncHandler(async(req,res)=>res.type('image/jpeg').send(await keepsakesQuoteProof('session',photoBearer(req),id.parse(req.params.quoteId),{itemIndex:Number(req.params.itemIndex),side:req.params.side,recipientIndex:Number(req.params.recipientIndex)}))));
keepsakesPublicRouter.get('/photos/collection' ,wrap(r=>photoAccess.photoCollection(photoBearer(r))));
keepsakesPublicRouter.get('/photos/assets/:id/download',asyncHandler(async(req,res)=>{const file=await photoAccess.collectionDownload(photoBearer(req),id.parse(req.params.id));res.type(file.mime).attachment(file.filename).send(file.bytes);}));
keepsakesPublicRouter.get('/photos/assets/:id',asyncHandler(async(req,res)=>res.type('image/jpeg').send(await photoAccess.collectionPhoto(photoBearer(req),id.parse(req.params.id)))));

keepsakesPublicRouter.get(access,wrap(r=>shop.keepsakesView(r.params.type,r.params.token)));
keepsakesPublicRouter.get(access+'/assets/:id',asyncHandler(async(req,res)=>res.type('image/jpeg').send(await shop.keepsakesAsset(req.params.type,req.params.token,id.parse(req.params.id)))));
keepsakesPublicRouter.post(access+'/postcard-preview',rateLimit({windowMs:60000,limit:45,standardHeaders:true,legacyHeaders:false}),asyncHandler(async(req,res)=>{
 const input=z.object({productId:id,variantId:z.string().max(150),message:z.string().max(600).default(''),messageFont:z.enum(POSTCARD_FONTS.map(f=>f.id)).default('classic'),messageColor:z.enum(POSTCARD_COLORS.map(c=>c.value)).default('#26221d'),postcardArtworkColor:z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#111111')}).strict().parse(req.body);
 res.type('image/jpeg').send(await shop.keepsakesPostcardPreview(req.params.type,req.params.token,input));
}));
keepsakesPublicRouter.post(access+'/quote',rateLimit({windowMs:60000,limit:5,standardHeaders:true,legacyHeaders:false}),wrap(r=>shop.quoteKeepsakes(r.params.type,r.params.token,r.body)));
keepsakesPublicRouter.post(access+'/checkout',rateLimit({windowMs:60000,limit:5,standardHeaders:true,legacyHeaders:false}),wrap(r=>shop.checkoutKeepsakes(r.params.type,r.params.token,id.parse(r.body.quoteId),{proofReviewed:r.body.proofReviewed===true,printApprovalVersion:r.body.printApprovalVersion})));
keepsakesPublicRouter.get(access+'/quotes/:quoteId/proofs/:itemIndex/:side/:recipientIndex',asyncHandler(async(req,res)=>res.type('image/jpeg').send(await keepsakesQuoteProof(req.params.type,req.params.token,id.parse(req.params.quoteId),{itemIndex:Number(req.params.itemIndex),side:req.params.side,recipientIndex:Number(req.params.recipientIndex)}))));
keepsakesPublicRouter.get('/orders/:token/items/:index/preview',asyncHandler(async(req,res)=>res.type('image/jpeg').send(await shop.keepsakesOrderPreview(req.params.token,z.coerce.number().int().min(0).max(29).parse(req.params.index)))));
keepsakesPublicRouter.get('/orders/:token/edited/:id',asyncHandler(async(req,res)=>{const file=await editing.editedDownload(req.params.token,id.parse(req.params.id));res.type(file.mime).attachment(file.filename).send(file.bytes);}));
keepsakesPublicRouter.get('/orders/:token',wrap(r=>shop.keepsakesOrderView(r.params.token)));
keepsakesPublicRouter.get('/artwork/:token',asyncHandler(async(req,res)=>res.type('image/png').send(await keepsakesSupplierArtwork(req.params.token))));
keepsakesPublicRouter.get('/whcc-print-test-artwork',asyncHandler(async(req,res)=>{
 if(process.env.APP_ENV!=='staging')return res.sendStatus(404);
 const {default:sharp}=await import('sharp');
 const testImage=await sharp({create:{width:1800,height:1200,channels:3,background:'#96816e'}})
  .withMetadata({density:300}).jpeg().toBuffer();
 res.type('image/jpeg').send(testImage);
}));
keepsakesPublicRouter.get('/orders/:token/downloads/:id',asyncHandler(async(req,res)=>{const file=await shop.keepsakesDownload(req.params.token,id.parse(req.params.id));res.type(file.mime).attachment(file.filename).send(file.bytes);}));

export const keepsakesAdminRouter=Router();
keepsakesAdminRouter.use(authenticate,noCache,requirePermission('read:events'));
keepsakesAdminRouter.use('/albums/:id',asyncHandler(async(req,_res,next)=>{shop.assertKeepsakes();await assertFiestaReviewAccess(id.parse(req.params.id),req.user);next();}));
keepsakesAdminRouter.get('/albums/:id',wrap(r=>admin.keepsakesAlbumAdmin(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.put('/albums/:id',requirePermission('write:operations'),wrap(r=>admin.saveKeepsakesSettings(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/albums/:id/strip-captures',requirePermission('write:operations'),wrap(async r=>{
 const {saveStripCaptures}=await import('../services/keepsakes-strip-crops.js');
 return saveStripCaptures(id.parse(r.params.id),r.body,r.user);
}));
keepsakesAdminRouter.post('/albums/:id/sessions',requirePermission('write:operations'),wrap(r=>admin.saveKeepsakesSession(id.parse(r.params.id),r.body,r.user)));
const layoutListPath='/albums/:id/event-layouts';
const layoutPath=layoutListPath+'/:variant';
const layoutWrite=requirePermission('write:operations');
function eventLayoutAlbum(req) {
 if (!['staging','development','test'].includes(process.env.APP_ENV)) throw new AppError('Event layouts are unavailable.',404,'NOT_FOUND');
 return id.parse(req.params.id);
}
function eventLayoutParams(req) {
 const albumId=eventLayoutAlbum(req);
 const variant=req.params.variant;
 const [base,fingerprint,extraFingerprint]=variant.split('~');
 const [product,orientation,count,extra]=base.split(':');
 const shared=product===sharedPrintLayoutProduct;
 if (extraFingerprint!==undefined || (fingerprint!==undefined && !/^[0-9a-f]{32}$/.test(fingerprint)) || (!shared && !Object.hasOwn(layoutProducts,product)) || (shared && !orientation) || extra!==undefined ||
     (orientation!==undefined && !layoutOrientations.includes(orientation)) ||
     (count!==undefined && ((!shared && !multiPhotoLayoutProducts.includes(product)) || (!/^[234]$/.test(count) && !(shared && count==='display'))))) throw new AppError('Unknown layout product.',404,'NOT_FOUND');
 return {albumId,variant,orientation,count};
}
function eventSampleAlbum(req){
 if(eventKeepsakesEnabled())return id.parse(req.params.id);
 return eventLayoutAlbum(req);
}
const samplePath='/albums/:id/event-samples';
keepsakesAdminRouter.get('/albums/:id/event-test-orders',layoutWrite,wrap(r=>eventTestOrders(eventLayoutAlbum(r))));
keepsakesAdminRouter.get(samplePath,layoutWrite,wrap(r=>eventSamples.adminSamples(eventSampleAlbum(r))));
keepsakesAdminRouter.post(samplePath+'/:product',layoutWrite,wrap(r=>eventSamples.addSample(eventSampleAlbum(r),r.params.product,r.body)));
keepsakesAdminRouter.patch(samplePath+'/:sampleId',layoutWrite,wrap(r=>eventSamples.editSample(eventSampleAlbum(r),id.parse(r.params.sampleId),r.body)));
keepsakesAdminRouter.delete(samplePath+'/:sampleId/:revision',layoutWrite,wrap(r=>eventSamples.removeSample(eventSampleAlbum(r),id.parse(r.params.sampleId),id.parse(r.params.revision))));
keepsakesAdminRouter.get(samplePath+'/:sampleId/image',layoutWrite,asyncHandler(async(req,res)=>{
 res.type('image/webp').send(await eventSamples.sampleImage(id.parse(req.params.sampleId),[eventSampleAlbum(req)]));
}));
keepsakesAdminRouter.get(layoutListPath,layoutWrite,wrap(async req=>{
 const {rows:layouts}=await query('SELECT variant, revision, approved_at FROM keepsakes_event_layouts WHERE album_id=$1',[eventLayoutAlbum(req)]);
 return {layouts};
}));
keepsakesAdminRouter.get(layoutListPath+'/postcard-back',layoutWrite,asyncHandler(async(req,res)=>{
 const albumId=eventLayoutAlbum(req);
 const {rows:[approved]}=await query(`SELECT id FROM gallery_postcard_back_artworks
   WHERE album_id=$1 AND status='APPROVED' ORDER BY version DESC LIMIT 1`,[albumId]);
 if (!approved) return res.type('image/png').send(await standardPostcardBack());
 const artwork=await artworkMedia(albumId,approved.id);
 res.type(artwork.mime);
 await pipeline(artwork.stream,res);
}));
keepsakesAdminRouter.get(layoutPath+'/artwork',layoutWrite,asyncHandler(async(req,res)=>{
 const {albumId,variant}=eventLayoutParams(req);
 const {rows:[layout]}=await query('SELECT artwork FROM keepsakes_event_layouts WHERE album_id=$1 AND variant=$2 AND revision=$3',[albumId,variant,id.parse(req.query.revision)]);
 if (!layout) throw new AppError('Layout artwork unavailable.',404,'NOT_FOUND');
 res.type('image/png').send(layout.artwork);
}));
keepsakesAdminRouter.put(layoutPath,layoutWrite,wrap(async req=>{
 const {albumId,variant,orientation,count}=eventLayoutParams(req);
 const {png,revision}=z.object({png:z.string().max(12_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),revision:id.nullable()}).strict().parse(req.body);
 const bytes=Buffer.from(png,'base64');
 let artwork;
 try {
  const input=sharp(bytes,{limitInputPixels:16_000_000});
  const metadata=await input.metadata();
  if (metadata.format!=='png' || (!metadata.hasAlpha && count!=='display')) throw new Error();
  const actual=metadata.width===metadata.height ? 'square' : metadata.width>metadata.height ? 'landscape' : 'portrait';
  if (actual !== (orientation ?? 'square')) {
   throw new AppError(`Upload a ${orientation ?? 'square'} PNG for this option.`,400,'INVALID_LAYOUT_ORIENTATION');
  }
  artwork=await input.png().toBuffer();
 } catch (error) {
  if (error instanceof AppError) throw error;
  throw new AppError('Upload a transparent PNG up to 16 megapixels.',400,'INVALID_LAYOUT');
 }
 const args=[albumId,variant,artwork];
 const result=revision
  ? await query(`UPDATE keepsakes_event_layouts SET artwork=$3, windows='[]', revision=gen_random_uuid(), approved_at=now()
      WHERE album_id=$1 AND variant=$2 AND revision=$4 RETURNING variant, revision, approved_at`,[...args,revision])
  : await query(`INSERT INTO keepsakes_event_layouts(album_id,variant,artwork,windows,approved_at)
      VALUES($1,$2,$3,'[]',now()) ON CONFLICT DO NOTHING RETURNING variant, revision, approved_at`,args);
 if (!result.rowCount) throw new AppError('This layout changed. Reload it and try again.',409,'LAYOUT_CHANGED');
 return {layout:result.rows[0]};
}));
keepsakesAdminRouter.post(layoutPath+'/reuse',layoutWrite,wrap(async req=>{
 const {albumId,variant,orientation}=eventLayoutParams(req);
 const {source,sourceRevision,revision}=z.object({
  source:z.string().max(80),sourceRevision:id,revision:id.nullable()
 }).strict().parse(req.body);
 const [product,...option]=variant.split(':');
 const [sourceProduct,...sourceOption]=source.split(':');
 if (!orientation || !reusableLayoutProducts.includes(product) || !reusableLayoutProducts.includes(sourceProduct) ||
     product===sourceProduct || option.join(':')!==sourceOption.join(':')) {
  throw new AppError('Choose a layout with the same orientation and photo count.',400,'INVALID_LAYOUT_SOURCE');
 }
 const params=[albumId,variant,source,sourceRevision];
 const result=revision
  ? await query(`UPDATE keepsakes_event_layouts AS target
      SET artwork=source.artwork, windows=source.windows, revision=gen_random_uuid(), approved_at=now()
      FROM keepsakes_event_layouts AS source
      WHERE target.album_id=$1 AND target.variant=$2 AND target.revision=$5
        AND source.album_id=$1 AND source.variant=$3 AND source.revision=$4 AND source.approved_at IS NOT NULL
      RETURNING target.variant, target.revision, target.approved_at`,[...params,revision])
  : await query(`INSERT INTO keepsakes_event_layouts(album_id,variant,artwork,windows,approved_at)
      SELECT album_id,$2,artwork,windows,now() FROM keepsakes_event_layouts
      WHERE album_id=$1 AND variant=$3 AND revision=$4 AND approved_at IS NOT NULL
      ON CONFLICT DO NOTHING RETURNING variant, revision, approved_at`,params);
 if (!result.rowCount) throw new AppError('A layout changed. Refresh the page and try again.',409,'LAYOUT_CHANGED');
 return {layout:result.rows[0]};
}));
keepsakesAdminRouter.patch(layoutPath,layoutWrite,wrap(async req=>{
 const {albumId,variant}=eventLayoutParams(req);
 const {rows:[layout]}=await query(`UPDATE keepsakes_event_layouts SET approved_at=NULL, revision=gen_random_uuid()
   WHERE album_id=$1 AND variant=$2 AND revision=$3 RETURNING variant, revision, approved_at`,[albumId,variant,id.parse(req.body.revision)]);
 if (!layout) throw new AppError('This layout changed. Reload it and try again.',409,'LAYOUT_CHANGED');
 return {layout};
}));
keepsakesAdminRouter.get('/albums/:id/layout-sessions/:sessionId/files/:mediaId',requirePermission('write:operations'),asyncHandler(async(req,res)=>{
 const {id:albumId,sessionId,mediaId}=z.object({id,sessionId:id,mediaId:id}).parse(req.params);
 if(process.env.APP_ENV==='production')throw new AppError('Layout proofs are unavailable.',404,'NOT_FOUND');
 const {rows:[media]}=await query(`SELECT m.* FROM gallery_photo_sessions s
   JOIN gallery_session_assets a ON a.session_id=s.id AND a.album_id=s.album_id
   JOIN gallery_media m ON m.id=a.media_id AND m.album_id=a.album_id
   WHERE s.album_id=$1 AND s.id=$2 AND m.id=$3 AND m.status<>'ARCHIVED'
     AND m.mime_type IN ('image/jpeg','image/png','image/webp')
     AND (m.id=s.anchor_media_id OR (a.kind='ORIGINAL' AND NOT a.branded))`,[albumId,sessionId,mediaId]);
 if(!media)throw new AppError('Session image unavailable.',404,'NOT_FOUND');
 res.type(media.mime_type).send(await verifiedGalleryBytes(media));
}));
keepsakesAdminRouter.use(requirePermission('read:finance'),(req,_res,next)=>{try{admin.assertKeepsakesManager(req.user);next();}catch(e){next(e);}});
keepsakesAdminRouter.post('/station-proposal/preview',wrap(r=>{const selections=z.array(z.object({experience_id:id,packages:z.array(z.object({package_id:id}).passthrough()).optional()}).passthrough()).parse(r.body.selections||[]);return stationProposalQuote(r.body.configuration,selections,r.user);}));
keepsakesAdminRouter.get('/station-policy',wrap(r=>stationPolicyAdmin(r.user)));
keepsakesAdminRouter.post('/station-policy/preview',wrap(r=>previewStationPolicy(r.body,r.user)));
keepsakesAdminRouter.get('/books/suppliers/:provider',wrap(r=>premiumSupplierCatalogue(z.enum(['WHCC','GELATO']).parse(r.params.provider),z.object({product:z.string().max(400).optional(),catalog:z.string().max(100).optional(),search:z.coerce.boolean().optional(),offset:z.coerce.number().int().min(0).max(10000).optional(),operation:z.enum(['DETAIL','PRICES','COVER']).optional(),pageCount:z.coerce.number().int().min(1).max(1000).optional(),cursor:z.string().max(200).optional()}).strict().parse(r.query),r.user)));
keepsakesAdminRouter.get('/discounts',wrap(r=>discounts.listKeepsakesDiscounts(r.user)));
keepsakesAdminRouter.post('/discounts',requirePermission('write:integrations'),wrap(r=>discounts.createKeepsakesDiscount(r.body,r.user)));
keepsakesAdminRouter.put('/discounts/:id',requirePermission('write:integrations'),wrap(r=>discounts.toggleKeepsakesDiscount(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.get('/shipping',wrap(r=>shipping.shippingAdmin(r.user)));
keepsakesAdminRouter.post('/shipping/orders/:id/manual',requirePermission('write:operations'),wrap(r=>manualShipOrder(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/shipping/orders/:id/manual/delivered',requirePermission('write:operations'),wrap(r=>confirmManualDelivery(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.get('/shipping/orders',wrap(r=>shipping.shippingOrders(r.user)));
keepsakesAdminRouter.put('/shipping',requirePermission('write:integrations'),wrap(r=>shipping.saveShipping(r.body,r.user)));
keepsakesAdminRouter.post('/shipping/orders/:id/package',requirePermission('write:operations'),wrap(r=>shipping.saveOrderPackage(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/shipping/orders/:id/parcels/:index/rate',requirePermission('write:operations'),wrap(r=>shipping.quoteLabel(id.parse(r.params.id),z.coerce.number().int().min(0).max(24).parse(r.params.index),r.user)));
keepsakesAdminRouter.post('/shipping/orders/:id/parcels/:index/label',requirePermission('write:operations'),wrap(r=>shipping.createLabel(id.parse(r.params.id),z.coerce.number().int().min(0).max(24).parse(r.params.index),r.body,r.user)));
keepsakesAdminRouter.post('/shipping/labels/:id/simulate-tracking',requirePermission('write:operations'),wrap(r=>shipping.simulateLabelTracking(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/shipping/labels/:id/refresh',requirePermission('write:operations'),wrap(r=>shipping.refreshLabel(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.post('/shipping/labels/:id/reconcile',requirePermission('write:operations'),wrap(r=>shipping.reconcileLabel(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/shipping/labels/:id/verify-void',requirePermission('write:operations'),wrap(r=>shipping.verifyLabelVoid(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.get('/postcards/:id',wrap(r=>postcardProofs.postcardProofView(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.get('/postcards/:id/:side',asyncHandler(async(req,res)=>res.type('image/png').attachment('Lola-postcard-'+req.params.side+'.png').send(await postcardProofs.postcardProofBytes(id.parse(req.params.id),z.enum(['front','back']).parse(req.params.side),req.user))));
keepsakesAdminRouter.put('/postcards/:id/:side',requirePermission('write:operations'),raw({type:['image/png','image/jpeg'],limit:'18mb'}),wrap(r=>postcardProofs.replacePostcardProof(id.parse(r.params.id),z.enum(['front','back']).parse(r.params.side),r.body,r.user)));
keepsakesAdminRouter.post('/postcards/:id/approve',requirePermission('write:operations'),wrap(r=>postcardProofs.approvePostcardProof(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/postcards/:id/refresh',requirePermission('write:operations'),wrap(r=>postcardProofs.refreshPostcardStatus(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.get('/production',wrap(r=>production.productionJobs(r.user)));
keepsakesAdminRouter.get('/production/:id/artwork',asyncHandler(async(req,res)=>res.type('image/png').attachment('Lola-print-artwork.png').send(await production.productionArtwork(id.parse(req.params.id),req.user))));
keepsakesAdminRouter.post('/production/:id/progress',requirePermission('write:operations'),wrap(r=>production.progressProduction(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.get('/editing',wrap(r=>editing.editingJobs(r.user)));
keepsakesAdminRouter.get('/editing/:id/source/:index',asyncHandler(async(req,res)=>{const file=await editing.editingSource(id.parse(req.params.id),z.coerce.number().int().min(0).max(1).parse(req.params.index),req.user);res.type(file.mime).attachment('Lola-edit-source.jpg').send(file.bytes);}));
keepsakesAdminRouter.post('/editing/:id/:deliverable',requirePermission('write:operations'),raw({type:['image/jpeg','image/png'],limit:'20mb'}),wrap(r=>editing.completeEditedOutput(id.parse(r.params.id),r.params.deliverable,r.body,r.user)));
keepsakesAdminRouter.get('/books',wrap(r=>books.bookAdmin(r.user)));
keepsakesAdminRouter.get('/books/whcc-qualification',wrap(r=>whccQualificationCatalogue(r.user)));
keepsakesAdminRouter.post('/books/whcc-qualification',requirePermission('write:integrations'),wrap(r=>qualifyWhccConfiguration(r.body,r.user)));
keepsakesAdminRouter.post('/whcc-print-test-reference',requirePermission('write:integrations'),wrap(async r=>{
 const {assertKeepsakesManager}=await import('../services/keepsakes-admin-service.js');
 assertKeepsakesManager(r.user);
 if(process.env.APP_ENV!=='staging')throw new AppError('Staging only.',404,'NOT_FOUND');
 const {product}=z.object({product:z.enum(['metal-print','premium-acrylic'])}).strict().parse(r.body);
 const {configureWhccPrint,prepareWhccPrintSubmission}=await import('../services/keepsakes-whcc-print.js');
 const {whccSandboxAddress}=await import('../services/keepsakes-whcc-editor.js');
 const id=await configureWhccPrint(product,'https://stagingapi.thelolabooth.com/api/keepsakes/whcc-print-test-artwork',`lola-staging-shipping-${product}-v1`);
 const {shippingCents}=await prepareWhccPrintSubmission(id,1,whccSandboxAddress);
 return {id,shippingCents};
}));
keepsakesAdminRouter.post('/books/drafts/:id/whcc-test-submission',requirePermission('write:integrations'),wrap(async r=>{
 const {submitWhccSandboxBook}=await import('../services/keepsakes-whcc-editor.js');
 return submitWhccSandboxBook(id.parse(r.params.id),r.user);
}));
keepsakesAdminRouter.get('/books/drafts/:id/whcc-test-submission',requirePermission('write:integrations'),wrap(async r=>{
 const {readWhccSandboxBook}=await import('../services/keepsakes-whcc-editor.js');
 return readWhccSandboxBook(id.parse(r.params.id),r.user);
}));
keepsakesAdminRouter.put('/books/drafts/:id/proof/:revision',requirePermission('write:integrations'),raw({type:'application/pdf',limit:'10mb'}),wrap(r=>
 books.uploadBookProof(id.parse(r.params.id),z.coerce.number().int().positive().parse(r.params.revision),r.body,r.user)
));
keepsakesAdminRouter.post('/books/drafts/:id/whcc-editor',requirePermission('write:integrations'),wrap(async r=>{
 const {openWhccTestEditor}=await import('../services/keepsakes-whcc-editor.js');
 return openWhccTestEditor(id.parse(r.params.id),r.user);
}));
keepsakesAdminRouter.get('/books/drafts/:id/whcc-editor',requirePermission('write:integrations'),wrap(async r=>{
 const {readWhccTestEditor}=await import('../services/keepsakes-whcc-editor.js');
 return readWhccTestEditor(id.parse(r.params.id),r.user);
}));
keepsakesAdminRouter.get('/catalogue',wrap(()=>keepsakesCoreCatalogue({admin:true})));
keepsakesAdminRouter.get('/',wrap(r=>admin.keepsakesDashboard(r.user)));
const eventProductionIndex=z.coerce.number().int().min(0).max(29);
const eventProductionPath='/orders/:id/event-fulfillment';
keepsakesAdminRouter.post(eventProductionPath+'/front/:index',layoutWrite,wrap(r=>eventFulfillment.saveEventFront(id.parse(r.params.id),eventProductionIndex.parse(r.params.index),r.body,r.user)));
keepsakesAdminRouter.get(eventProductionPath+'/front/:index',layoutWrite,asyncHandler(async(req,res)=>{
 res.type('image/png').send(await eventFulfillment.getEventFront(id.parse(req.params.id),eventProductionIndex.parse(req.params.index),req.user));
}));
keepsakesAdminRouter.get(eventProductionPath+'/capture/:index/:position',layoutWrite,asyncHandler(async(req,res)=>{
 const capture=await eventFulfillment.eventCapture(id.parse(req.params.id),eventProductionIndex.parse(req.params.index),z.coerce.number().int().min(0).max(3).parse(req.params.position),req.user);
 res.type(capture.mime).attachment(`capture-${Number(req.params.position)+1}`).send(capture.bytes);
}));
keepsakesAdminRouter.post(eventProductionPath+'/release',layoutWrite,wrap(r=>eventFulfillment.releaseEventOrder(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/orders/:id/progress',requirePermission('write:operations'),wrap(r=>production.progressOrderProduction(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/orders/:id/items/:jobId/retry',requirePermission('write:operations'),wrap(r=>admin.retryKeepsakesItem(id.parse(r.params.id),id.parse(r.params.jobId),r.user)));
keepsakesAdminRouter.get('/fulfillments/:id/artwork/:index',asyncHandler(async(req,res)=>res.type('image/png').attachment('Lola-print-artwork.png').send(await production.fulfillmentArtwork(id.parse(req.params.id),z.coerce.number().int().min(0).max(30).parse(req.params.index),req.user))));
keepsakesAdminRouter.post('/orders/:id/dropbox-source',wrap(r=>{
 const input=z.object({itemIndex:z.number().int().min(0),captureIndex:z.number().int().min(0),role:z.enum(['branded','unbranded'])}).parse(r.body);
 return admin.keepsakesAdminDropboxLink(id.parse(r.params.id),input.itemIndex,input.captureIndex,input.role,r.user);
}));
keepsakesAdminRouter.get('/orders/:id',wrap(r=>admin.keepsakesAdminOrder(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.get('/integrations/prodigi',wrap(()=>keepsakesProdigiIntegration()));
keepsakesAdminRouter.use(requirePermission('write:integrations'));
keepsakesAdminRouter.post('/station-policy/publish',wrap(r=>publishStationPolicy(r.body,r.user)));
keepsakesAdminRouter.put('/station-policy',wrap(r=>saveStationPolicy(r.body,r.user)));
keepsakesAdminRouter.put('/catalogue/:key/configuration',wrap(r=>configureCoreRetail(r.params.key,r.body,r.user)));
keepsakesAdminRouter.put('/catalogue/:key/price',wrap(r=>saveCoreCataloguePrice(r.params.key,r.body,r.user)));
keepsakesAdminRouter.post('/products',wrap(()=>{throw new AppError('Use the approved 12-product catalogue.',409,'KEEPSAKES_CATALOGUE_REPLACED');}));
keepsakesAdminRouter.put('/products/:id',wrap(()=>{throw new AppError('Use the approved 12-product catalogue.',409,'KEEPSAKES_CATALOGUE_REPLACED');}));
keepsakesAdminRouter.post('/products/:id/verify',wrap(r=>admin.verifyKeepsakesProduct(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.post('/orders/:id/adjustments/preview',wrap(r=>adjustments.previewKeepsakesAdjustment(id.parse(r.params.id),r.body,r.user)));
keepsakesAdminRouter.post('/orders/:id/adjustments/:adjustmentId/confirm',wrap(r=>adjustments.executeKeepsakesAdjustment(id.parse(r.params.id),id.parse(r.params.adjustmentId),r.body,r.user)));
keepsakesAdminRouter.post('/orders/:id/retry',wrap(r=>admin.retryKeepsakesOrder(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.post('/orders/:id/cancel',wrap(r=>admin.cancelKeepsakesOrder(id.parse(r.params.id),r.user)));
keepsakesAdminRouter.post('/orders/:id/refund',wrap(r=>admin.cancelKeepsakesOrder(id.parse(r.params.id),r.user,{refund:true,reason:z.string().max(200).parse(r.body.reason||'requested_by_customer')})));
keepsakesAdminRouter.post('/integrations/prodigi/test',wrap(()=>{throw new AppError('Prodigi is retired from the new catalogue.',409,'KEEPSAKES_PROVIDER_RETIRED');}));
keepsakesAdminRouter.post('/integrations/prodigi/sync',wrap(()=>{throw new AppError('Prodigi is retired from the new catalogue.',409,'KEEPSAKES_PROVIDER_RETIRED');}));

keepsakesAdminRouter.patch('/books/variants/:id/price',requirePermission('write:integrations'),wrap(r=>books.updateBookPrice(id.parse(r.params.id),r.body,r.user)));

keepsakesAdminRouter.put('/books/variants/:id/mapping',wrap(r=>books.verifyBookMapping(id.parse(r.params.id),r.body,r.user)));
