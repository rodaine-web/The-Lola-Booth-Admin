import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {normalizeEventFront} from '../server/src/services/keepsakes-event-fulfillment.js';

const image=(width,height)=>sharp({create:{width,height,channels:3,background:'#ffffff'}}).png().toBuffer();

test('event fronts retain required print size and density',async()=>{
 const item={product:{provider:'IN_HOUSE'},variant:{printSpec:{widthPx:600,heightPx:900,dpi:300}}};
 const result=await normalizeEventFront(await image(600,900),item);
 const metadata=await sharp(result).metadata();
 assert.equal(metadata.width,600);
 assert.equal(metadata.height,900);
 assert.equal(metadata.density,300);
 await assert.rejects(normalizeEventFront(await image(900,600),item),/600 × 900 pixels/);
});
test('postcard fronts must match the existing Lob bleed canvas',async()=>{
 const item={product:{provider:'LOB'},variant:{}};
 await assert.rejects(normalizeEventFront(await image(1800,1200),item),/1875 × 1275 pixels/);
 const result=await normalizeEventFront(await image(1875,1275),item);
 assert.equal((await sharp(result).metadata()).width,1875);
});
