import {fileURLToPath} from 'node:url';
import {createCanvas, GlobalFonts} from '@napi-rs/canvas';
import sharp from 'sharp';
import {AppError} from '../utils/errors.js';
import {normalizeUsMailAddress} from '../../../shared/us-mail-address.js';
import {renderPhoto} from './lob-print-ready-service.js';
import {STANDARD_POSTCARD_TEMPLATE,STANDARD_POSTCARD_MESSAGE,STANDARD_POSTCARD_LINES} from '../../../shared/postcard-template.js';
import {themeStandardPostcard,themeEventPostcard} from './keepsakes-postcard-template.js';

const WIDTH = 1875, HEIGHT = 1275, SAFE = 37;
import {POSTCARD_FONTS,POSTCARD_COLORS,DEFAULT_MESSAGE_FONT,DEFAULT_MESSAGE_COLOR} from '../../../shared/postcard-message-styles.js';
const registeredFonts = new Map(POSTCARD_FONTS.map(font => [font.id, GlobalFonts.registerFromPath(fileURLToPath(new URL('../../../public/'+font.file,import.meta.url)),font.family)]));
const fail = (message, code = 'KEEPSAKES_LOB_INVALID', status = 422, details) => {throw new AppError(message, status, code, details);};

import {eventKeepsakesLiveEnabled} from '../../../shared/keepsakes-environment.js';
function lobKey(config,liveEvent) {
  if(liveEvent&&eventKeepsakesLiveEnabled(config))return config.LOB_LIVE_API_KEY;
  const environment = config.APP_ENV || config.NODE_ENV;
  if (!['staging', 'development', 'test'].includes(environment) || config.APP_ENV === 'production'
      || config.LOB_STAGING_TEST_ENABLED !== 'true' || !/^test_[A-Za-z0-9]+$/.test(config.LOB_TEST_API_KEY || '')) {
    fail('Guest postcard fulfillment requires the explicitly enabled Lob sandbox and a test secret key.', 'KEEPSAKES_LOB_SANDBOX_REQUIRED', 403);
  }
  return config.LOB_TEST_API_KEY;
}

async function backCanvas(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 18 * 1024 * 1024) fail('Approved postcard back bytes are required.');
  try {
    const metadata = await sharp(bytes, {limitInputPixels: 10_000_000}).metadata();
    if (!['png', 'jpeg'].includes(metadata.format) || (metadata.pages ?? 1) !== 1 || metadata.width !== WIDTH || metadata.height !== HEIGHT
        || metadata.orientation && metadata.orientation !== 1) fail('The approved back must be an upright 1875 × 1275 image. Review its layout before use.', 'KEEPSAKES_LOB_BACK_SPEC');
    return sharp(bytes, {limitInputPixels: 10_000_000}).flatten({background: '#ffffff'}).removeAlpha();
  } catch (error) {
    if (error instanceof AppError) throw error;
    fail('The approved postcard back could not be decoded.', 'KEEPSAKES_LOB_BACK_SPEC');
  }
}

export function validateKeepsakesMessageZone(zone) {
  if (!zone || !['x', 'y', 'width', 'height'].every(key => Number.isInteger(zone[key]))
      || zone.x < SAFE || zone.y < SAFE || zone.width < 100 || zone.height < 80
      || zone.x + zone.width > 900 || zone.y + zone.height > HEIGHT - SAFE) {
    fail('Configure an approved blank message area on the left of the postcard, inside its safe margin.', 'MESSAGE_ZONE_REQUIRED');
  }
  return {x: zone.x, y: zone.y, width: zone.width, height: zone.height};
}

function wrapMessage(message, context, maxWidth) {
  const lines = [];
  for (const paragraph of message.split('\n')) {
    if (!paragraph) {lines.push(''); continue;}
    let line = '';
    for (const word of paragraph.split(/ +/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width <= maxWidth) {line = candidate; continue;}
      if (line) {lines.push(line); line = '';}
      // Long words are wrapped, never truncated. Canvas text rendering treats
      // angle brackets and XML entities literally; no guest text enters SVG.
      for (const {segment} of new Intl.Segmenter('en', {granularity: 'grapheme'}).segment(word)) {
        if (context.measureText(segment).width > maxWidth) fail('This message does not fit the approved message area.', 'MESSAGE_ZONE_REQUIRED');
        if (context.measureText(line + segment).width > maxWidth) {lines.push(line); line = '';}
        line += segment;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Preserve the approved composition exactly; only a configured blank left-side
 * message zone is drawn upon. No resize, brand relocation or guessed text area.
 * An empty message requires no zone. Output is always full-resolution PNG.
 */
export async function renderKeepsakesPostcardBack({bytes, message = '', messageZone, zone, messageFont=DEFAULT_MESSAGE_FONT, messageColor=DEFAULT_MESSAGE_COLOR,backTemplate,postcardArtworkColor='#111111',themeApprovedArtwork=false} = {}) {
  const standard=backTemplate===STANDARD_POSTCARD_TEMPLATE;
  let canvas = await backCanvas(standard?await themeStandardPostcard(bytes,postcardArtworkColor):bytes);
  if(!standard&&themeApprovedArtwork&&postcardArtworkColor!=='#111111'){
    canvas=await backCanvas(await themeEventPostcard(canvas,postcardArtworkColor));
  }
  if (typeof message !== 'string' || message.length > 600 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(message)) fail('The postcard message is invalid.');
  const font=POSTCARD_FONTS.find(font=>font.id===messageFont);
  if(!font||!POSTCARD_COLORS.some(color=>color.value===messageColor))fail('Choose one of the available postcard fonts and ink colors.');
  const text = message.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').trim();
  if (!text) return canvas.png({compressionLevel: 9}).toBuffer();
  if(standard){
    if(!registeredFonts.get(messageFont))fail('The licensed postcard message font is unavailable.','KEEPSAKES_LOB_FONT_UNAVAILABLE',503);
    const area=STANDARD_POSTCARD_MESSAGE,image=createCanvas(area.width,area.height),context=image.getContext('2d');
    context.font=`${font.size}px ${font.family}`;context.fillStyle=messageColor;context.textBaseline='alphabetic';
    const lines=wrapMessage(text,context,area.width-32);
    if(lines.length>STANDARD_POSTCARD_LINES.length)fail('Your note exceeds the nine writing lines. Please shorten it.','MESSAGE_ZONE_REQUIRED');
    for(const [index,line]of lines.entries()){
      const metrics=context.measureText(line);
      if(metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent>60)fail('This text does not fit the selected font.','MESSAGE_ZONE_REQUIRED');
      context.fillText(line,16,STANDARD_POSTCARD_LINES[index]-area.y-10);
    }
    return canvas.composite([{input:image.toBuffer('image/png'),left:area.x,top:area.y}]).png().toBuffer();
  }
  const area = validateKeepsakesMessageZone(messageZone || zone);
  if (!registeredFonts.get(messageFont)) fail('The licensed postcard message font is unavailable.', 'KEEPSAKES_LOB_FONT_UNAVAILABLE', 503);
  const pixels = await canvas.clone().extract({left: area.x, top: area.y, width: area.width, height: area.height}).raw().toBuffer();
  // Text may not erase brand art or an existing message. Only an explicitly
  // approved, genuinely blank light area is compatible with personalization.
  if (pixels.some(value => value < 245)) fail('The configured message area contains artwork. Choose an approved blank area.', 'MESSAGE_ZONE_REQUIRED');
  const image = createCanvas(area.width, area.height), context = image.getContext('2d');
  context.font = `${font.size}px ${font.family}`;
  context.fillStyle = messageColor; context.textBaseline = 'top';
  const padding = 16, lineHeight = Math.ceil(font.size*1.5);
  const lines = wrapMessage(text, context, area.width - padding * 2);
  if (lines.length * lineHeight > area.height - padding * 2) fail('The complete message does not fit the approved area. Shorten it or choose a larger approved zone.', 'MESSAGE_ZONE_REQUIRED');
  lines.forEach((line, index) => context.fillText(line, padding, padding + index * lineHeight));
  return canvas.composite([{input: image.toBuffer('image/png'), left: area.x, top: area.y}]).png({compressionLevel: 9}).toBuffer();
}

export function keepsakesLobAddress(address) {
  const normalized = normalizeUsMailAddress({name: address?.name, address_line1: address?.address1, address_line2: address?.address2,
    address_city: address?.city, address_state: address?.state, address_zip: address?.zip, address_country: address?.country});
  if (!normalized || normalized.name.length > 40 || normalized.address_line1.length > 64 || normalized.address_line2.length > 64) {
    fail('A complete US recipient and return address within Lob field limits are required.', 'KEEPSAKES_LOB_ADDRESS');
  }
  return normalized;
}

const safeText = value => typeof value === 'string' ? value.slice(0, 200) : null;
function postcardResult(value, expectedId) {
  if (!/^psc_[a-zA-Z0-9]+$/.test(value?.id || '') || expectedId && value.id !== expectedId) fail('The Lob sandbox response could not be reconciled.', 'KEEPSAKES_LOB_RESPONSE_INVALID', 502, {outcomeUnknown: true, retryable: false});
  // Preserve provider status values verbatim without returning private addresses,
  // prices, provider failure messages or any submitted metadata to the browser.
  return {id: value.id, status: safeText(value.status) || 'processed', send_date: safeText(value.send_date), expected_delivery_date: safeText(value.expected_delivery_date),
    date_created: safeText(value.date_created), date_modified: safeText(value.date_modified),
    tracking_events: Array.isArray(value.tracking_events) ? value.tracking_events.slice(0, 100).map(event => ({id: safeText(event.id), type: safeText(event.type), name: safeText(event.name), time: safeText(event.time)})) : [],
    failure_code: safeText(value.failure_reason?.error_code || value.failure_reason?.code)};
}

async function lobRequest(path, options, request, key, expectedId) {
  let response;
  try {
    response = await request(`https://api.lob.com/v1/${path}`, {...options, headers: {Authorization: 'Basic ' + Buffer.from(`${key}:`).toString('base64'), ...options.headers}, signal: AbortSignal.timeout(45000), redirect: 'error'});
  } catch {
    fail('Lob sandbox outcome is unconfirmed. Reconcile provider history before retrying.', 'KEEPSAKES_LOB_OUTCOME_UNKNOWN', 502, {outcomeUnknown: true, retryable: false});
  }
  if (!response.ok) {
    const uncertain = response.status >= 500 || response.status === 409;
    fail(uncertain ? 'Lob sandbox outcome is unconfirmed. Reconcile provider history before retrying.' : 'Lob rejected the sandbox request. Review artwork, address and account settings.',
      uncertain ? 'KEEPSAKES_LOB_OUTCOME_UNKNOWN' : 'KEEPSAKES_LOB_REJECTED', 502, {providerStatus: response.status, outcomeUnknown: uncertain, retryable: false});
  }
  let value;
  try {value = await response.json();} catch {fail('The Lob sandbox response could not be read. Reconcile before retrying.', 'KEEPSAKES_LOB_OUTCOME_UNKNOWN', 502, {outcomeUnknown: true, retryable: false});}
  return postcardResult(value, expectedId);
}

/** One paid retail postcard per persisted recipient/copy reservation. Caller
 * verifies Stripe payment and stores the idempotency key BEFORE calling this.
 * Lob keys expire after 24 hours: ambiguous older attempts require operator
 * reconciliation, never a fresh key or an automatic replay.
 */
export async function sendKeepsakesLob({idempotencyKey, front, back, to, from, quantity = 1,prepared=false,liveEvent=false} = {}, request = fetch, config = process.env) {
  const key=lobKey(config,liveEvent);
  if (quantity !== 1) fail('Persist a separate recipient/copy reservation for each postcard.', 'KEEPSAKES_LOB_QUANTITY');
  if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{1,256}$/.test(idempotencyKey)) fail('A persisted postcard idempotency key is required.', 'KEEPSAKES_LOB_IDEMPOTENCY');
  const recipient = keepsakesLobAddress(to), sender = keepsakesLobAddress(from);
  if (!Buffer.isBuffer(front) || !front.length || front.length > 18 * 1024 * 1024) fail('Print-resolution front artwork bytes are required.', 'KEEPSAKES_LOB_FRONT_SPEC');
  // Preserve every print pixel; adaptive PNG filtering greatly reduces photographic uploads.
  const {front:frontPng,back:backPng}=prepared?await validatePreparedKeepsakesLob(front,back):await prepareKeepsakesLobFiles(front,back);
  const form = new FormData();
  for (const [prefix, address] of [['to', recipient], ['from', sender]]) for (const [key, value] of Object.entries(address)) if (value) form.append(`${prefix}[${key}]`, value);
  form.append('size', '4x6'); form.append('mail_type', 'usps_first_class'); form.append('use_type', 'operational');
  form.append('description', 'The Lola Keepsakes guest-purchased postcard');
  form.append('metadata[keepsakes_reservation]', idempotencyKey);
  form.append('front', new Blob([frontPng], {type: 'image/png'}), 'keepsakes-front.png');
  form.append('back', new Blob([backPng], {type: 'image/png'}), 'keepsakes-approved-back.png');
  return lobRequest('postcards', {method: 'POST', headers: {'Idempotency-Key': idempotencyKey}, body: form}, request, key);
}

export async function reconcileKeepsakesLob(id, request = fetch, config = process.env,{liveEvent=false}={}) {
  const key=lobKey(config,liveEvent);
  if (!/^psc_[a-zA-Z0-9]+$/.test(id || '')) fail('A persisted Lob postcard reference is required.', 'KEEPSAKES_LOB_REFERENCE');
  return lobRequest(`postcards/${encodeURIComponent(id)}`, {method: 'GET'}, request, key, id);
}

export async function validatePreparedKeepsakesLob(front,back){
 if(!Buffer.isBuffer(front)||!Buffer.isBuffer(back)||front.length+back.length>4_800_000)fail('The complete print files exceed the safe Lob upload budget.','KEEPSAKES_LOB_ARTWORK_SIZE');
 for(const bytes of [front,back]){const m=await sharp(bytes,{limitInputPixels:10000000}).metadata();if(m.format!=='png'||m.width!==WIDTH||m.height!==HEIGHT||(m.pages||1)!==1||!m.density||m.density<299)fail('Prepared postcard artwork must be 1875 × 1275 pixels at 300 DPI.','KEEPSAKES_LOB_PREPARED_SPEC');}
 return {front,back};
}
export async function prepareKeepsakesLobFiles(front,back){
 const image=await renderPhoto(front),canvas=await backCanvas(back);
 const normalize=async input=>sharp(input,{limitInputPixels:10000000}).flatten({background:'#fff'}).removeAlpha().toColourspace('srgb').png({compressionLevel:9,adaptiveFiltering:true}).toBuffer();
 const frontPng=await sharp(await normalize(image)).withMetadata({density:300}).png({compressionLevel:9,adaptiveFiltering:true}).toBuffer();
 const backPng=await sharp(await normalize(await canvas.toBuffer())).withMetadata({density:300}).png({compressionLevel:9,adaptiveFiltering:true}).toBuffer();
 return validatePreparedKeepsakesLob(frontPng,backPng);
}
