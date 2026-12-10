import {eventKeepsakesEnabled} from '../../../shared/keepsakes-environment.js';
import { transparentOpenings } from '../../../shared/keepsakes-layout-openings.js';
import sharp from 'sharp';
import { query } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { sessionAssets } from './keepsakes-photo-access-service.js';
import { keepsakesSettings } from './keepsakes-service.js';
import { verifiedGalleryBytes } from './gallery-media-delivery.js';
import { artworkMedia } from './gallery-postcard-artwork-service.js';
import { standardPostcardBack } from './keepsakes-postcard-template.js';
import { sharedPrintPreviewProducts } from '../../../shared/keepsakes-event-layouts.js';

const unavailable = () => new AppError('Event layout preview unavailable.', 404, 'EVENT_LAYOUT_UNAVAILABLE');
const allowedPhoto = asset => asset.merchandise_eligible && !asset.branded && ['ORIGINAL', 'PROCESSED'].includes(asset.kind);
const productsFor = group => group === 'shared-print' ? sharedPrintPreviewProducts : [group];

export async function previewScope(token) {
  if (!eventKeepsakesEnabled()) throw unavailable();
  const { assets, albums, session } = await sessionAssets(token);
  const authorized = [];
  for (const albumId of new Set(assets.map(asset => asset.albumId))) {
    if(process.env.APP_ENV==='production'){
      const launch=await query('SELECT 1 FROM gallery_albums WHERE id=$1 AND keepsakes_store_live',[albumId]);
      if(!launch.rowCount)continue;
    }
    const settings = await keepsakesSettings(albumId);
    if (!settings.enabled) continue;
    const photos = assets.filter(asset => asset.albumId === albumId);
    const isCrop=asset=>settings.brandedMerchandise&&asset.kind==='EXTRACTED_CROP'&&asset.merchandise_eligible;
    const originalSessions = new Set(photos.filter(asset=>allowedPhoto(asset)||isCrop(asset)).map(asset => asset.session_id || asset.id));
    // A standalone composite can be used only when its own session has no authorized raw.
    authorized.push(...photos.filter(asset => allowedPhoto(asset) || isCrop(asset) ||
      (settings.brandedMerchandise && asset.kind === 'COMPOSITE' && asset.merchandise_eligible &&
        !originalSessions.has(asset.session_id || asset.id))));
  }
  return { assets: authorized, albums, session };

}

export async function eventLayoutOptions(token) {
  const { assets, albums } = await previewScope(token);
  const ids = [...new Set(assets.map(asset => asset.albumId))];
  const { rows } = await query(`SELECT album_id, variant, revision FROM keepsakes_event_layouts
    WHERE album_id=ANY($1::uuid[]) AND approved_at IS NOT NULL
      AND variant ~ '^(keychain|magnet|shared-print)(:(portrait|landscape)(:(2|3|4|display))?)?(~[0-9a-f]{32})?$'
    ORDER BY variant`, [ids]);
  return { options: rows.flatMap(row => {
    const [group, orientation = 'square', slots = '1'] = row.variant.split('~')[0].split(':');
    const photos = assets.filter(asset => asset.albumId === row.album_id);
    const count = slots === 'display' ? 0 : Number(slots);
    return [{
      id: row.revision, albumId: row.album_id, event: albums.find(album => album.id === row.album_id)?.title,
      orientation, count, products: productsFor(group), photoIds: photos.map(photo => photo.id)
    }];
  }) };
}

async function findLayout(token, revision) {
  const { assets } = await previewScope(token);
  const albumIds = [...new Set(assets.map(asset => asset.albumId))];
  const { rows:[layout] } = await query(`SELECT album_id, variant, artwork FROM keepsakes_event_layouts
     WHERE revision=$1 AND album_id=ANY($2::uuid[]) AND approved_at IS NOT NULL
       AND variant ~ '^(keychain|magnet|shared-print)(:(portrait|landscape)(:(2|3|4|display))?)?(~[0-9a-f]{32})?$'`, [revision, albumIds]);
  if (!layout) throw unavailable();
  return { layout, assets };
}

export async function eventLayoutPreview(token, revision, photoIds) {
  const { layout, assets } = await findLayout(token, revision);
  const slots = layout.variant.split('~')[0].split(':')[2] || '1';
  const count = slots === 'display' ? 0 : Number(slots);
  const ordered = photoIds.map(id => assets.find(asset => asset.id === id && asset.albumId === layout.album_id));
  if (photoIds.length > count || new Set(photoIds).size !== photoIds.length || ordered.some(asset => !asset) ||
      new Set(ordered.map(asset => asset.session_id || asset.id)).size > 1) throw unavailable();
  const overlay = await sharp(layout.artwork).resize({ width: 700, height: 700, fit: 'inside' }).ensureAlpha().png().toBuffer();
  if (!count) return overlay;
  const { data, info } = await sharp(overlay).raw().toBuffer({ resolveWithObject: true });
  const openings = transparentOpenings(data, info.width, info.height);
  if (openings.length !== count) {
    throw new AppError('This PNG needs one enclosed transparent opening for each photo in the layout.', 422, 'EVENT_LAYOUT_OPENINGS');
  }
  const layers = await Promise.all(openings.slice(0, ordered.length).map(async ({left,top,width,height},index) => ({
    left, top, input: await sharp(await verifiedGalleryBytes(ordered[index])).rotate()
      .resize(width,height,{fit:'cover',position:'centre'}).png().toBuffer()
  })));
  return sharp({ create:{ width:info.width,height:info.height,channels:4,background:'#ffffff' } })
    .composite([...layers,{ input:overlay }]).png().toBuffer();
}

export async function eventPostcardBack(token, revision) {
  const { layout } = await findLayout(token, revision);
  if (!layout.variant.startsWith('shared-print:')) throw unavailable();
  const { rows:[back] } = await query(`SELECT id FROM gallery_postcard_back_artworks
    WHERE album_id=$1 AND status='APPROVED' ORDER BY version DESC LIMIT 1`,[layout.album_id]);
  return back ? artworkMedia(layout.album_id, back.id) : { mime:'image/png', bytes:await standardPostcardBack() };
}
