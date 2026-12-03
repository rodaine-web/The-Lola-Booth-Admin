import sharp from 'sharp';
import { query } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { sessionAssets } from './keepsakes-photo-access-service.js';
import { verifiedGalleryBytes } from './gallery-media-delivery.js';
import { artworkMedia } from './gallery-postcard-artwork-service.js';
import { standardPostcardBack } from './keepsakes-postcard-template.js';
import { sharedPrintPreviewProducts } from '../../../shared/keepsakes-event-layouts.js';

const unavailable = () => new AppError('Event layout preview unavailable.', 404, 'EVENT_LAYOUT_UNAVAILABLE');
const allowedPhoto = asset => asset.merchandise_eligible && !asset.branded && ['ORIGINAL', 'PROCESSED'].includes(asset.kind);
const productsFor = group => group === 'shared-print' ? sharedPrintPreviewProducts : [group];

async function previewScope(token) {
  if (process.env.APP_ENV !== 'staging') throw unavailable();
  return sessionAssets(token);
}

export async function eventLayoutOptions(token) {
  const { assets, albums } = await previewScope(token);
  const ids = [...new Set(assets.filter(allowedPhoto).map(asset => asset.albumId))];
  const { rows } = await query(`SELECT album_id, variant, revision FROM keepsakes_event_layouts
    WHERE album_id=ANY($1::uuid[]) AND approved_at IS NOT NULL
      AND variant ~ '^(keychain|magnet|shared-print)(:(portrait|landscape)(:[234])?)?$'
    ORDER BY variant`, [ids]);
  return { options: rows.flatMap(row => {
    const [group, orientation = 'square', slots = '1'] = row.variant.split(':');
    const photos = assets.filter(asset => asset.albumId === row.album_id && allowedPhoto(asset));
    const count = Number(slots);
    if (photos.length < count) return [];
    return [{
      id: row.revision, albumId: row.album_id, event: albums.find(album => album.id === row.album_id)?.title,
      orientation, count, products: productsFor(group), photoIds: photos.map(photo => photo.id)
    }];
  }) };
}

async function findLayout(token, revision) {
  const { assets } = await previewScope(token);
  const albumIds = [...new Set(assets.filter(allowedPhoto).map(asset => asset.albumId))];
  const { rows:[layout] } = await query(`SELECT album_id, variant, artwork FROM keepsakes_event_layouts
     WHERE revision=$1 AND album_id=ANY($2::uuid[]) AND approved_at IS NOT NULL
       AND variant ~ '^(keychain|magnet|shared-print)(:(portrait|landscape)(:[234])?)?$'`, [revision, albumIds]);
  if (!layout) throw unavailable();
  return { layout, assets };
}

function transparentOpenings(pixels, width, height) {
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(seen.length);
  const openings = [];
  for (let index = 0; index < seen.length; index++) {
    if (seen[index] || pixels[index * 4 + 3] > 30) continue;
    let end = 1, left = width, right = 0, top = height, bottom = 0, edge = false;
    queue[0] = index;
    seen[index] = 1;
    for (let read = 0; read < end; read++) {
      const cell = queue[read], x = cell % width, y = Math.floor(cell / width);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      if (!x || !y || x === width - 1 || y === height - 1) edge = true;
      for (const next of [x ? cell - 1 : -1, x + 1 < width ? cell + 1 : -1,
        y ? cell - width : -1, y + 1 < height ? cell + width : -1]) {
        if (next < 0 || seen[next] || pixels[next * 4 + 3] > 30) continue;
        seen[next] = 1;
        queue[end++] = next;
      }
    }
    if (!edge && end >= seen.length * .012) openings.push({ left, top, width: right - left + 1, height: bottom - top + 1 });
  }
  return openings.sort((a,b) => Math.abs(a.top - b.top) > height * .025 ? a.top - b.top : a.left - b.left);
}

export async function eventLayoutPreview(token, revision, photoIds) {
  const { layout, assets } = await findLayout(token, revision);
  const count = Number(layout.variant.split(':')[2] || 1);
  const ordered = photoIds.map(id => assets.find(asset => asset.id === id && asset.albumId === layout.album_id && allowedPhoto(asset)));
  if (photoIds.length !== count || new Set(photoIds).size !== count || ordered.some(asset => !asset)) throw unavailable();
  const overlay = await sharp(layout.artwork).resize({ width: 700, height: 700, fit: 'inside' }).ensureAlpha().png().toBuffer();
  const { data, info } = await sharp(overlay).raw().toBuffer({ resolveWithObject: true });
  const openings = transparentOpenings(data, info.width, info.height);
  if (openings.length !== count) {
    throw new AppError('This PNG needs one enclosed transparent opening for each photo in the layout.', 422, 'EVENT_LAYOUT_OPENINGS');
  }
  const layers = await Promise.all(openings.map(async ({left,top,width,height},index) => ({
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
