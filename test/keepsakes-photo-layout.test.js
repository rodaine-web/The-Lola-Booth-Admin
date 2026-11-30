import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {renderKeepsakesArtwork} from '../server/src/services/keepsakes-artwork.js';
import {photoLayout} from '../shared/keepsakes-photo-layout.js';
const spec={widthPx:200,heightPx:200,dpi:100,bleedPx:0,safePx:0};
const quadrant=async()=>sharp({create:{width:400,height:400,channels:3,background:'#ff0000'}}).composite([{input:await sharp({create:{width:200,height:200,channels:3,background:'#00ff00'}}).png().toBuffer(),left:200,top:0},{input:await sharp({create:{width:200,height:200,channels:3,background:'#0000ff'}}).png().toBuffer(),left:0,top:200},{input:await sharp({create:{width:200,height:200,channels:3,background:'#ffff00'}}).png().toBuffer(),left:200,top:200}]).png().toBuffer();
const pixel=async(buffer,x,y)=>[...await sharp(buffer).removeAlpha().extract({left:x,top:y,width:1,height:1}).raw().toBuffer()];
test('resize changes printed size while zoom changes source detail at the same printed size',async()=>{
 const bytes=await quadrant(),original=await renderKeepsakesArtwork({bytes,spec,customization:{fit:'cover'}}),resized=await renderKeepsakesArtwork({bytes,spec,customization:{fit:'cover',imageScale:.5}}),zoomed=await renderKeepsakesArtwork({bytes,spec,customization:{fit:'cover',zoom:2}});
 assert.deepEqual(original.renderedSize,{widthPx:200,heightPx:200});assert.deepEqual(resized.renderedSize,{widthPx:100,heightPx:100});assert.deepEqual(zoomed.renderedSize,original.renderedSize);assert.equal(resized.crop.width,original.crop.width);assert.equal(zoomed.crop.width,200);assert.deepEqual(await pixel(resized.buffer,10,10),[255,255,255]);assert.deepEqual(await pixel(original.buffer,10,10),[255,0,0]);
});
test('flips mirror the actual final print and a source crop excludes unwanted content',async()=>{
 const bytes=await quadrant(),horizontal=await renderKeepsakesArtwork({bytes,spec,customization:{flipX:true}}),vertical=await renderKeepsakesArtwork({bytes,spec,customization:{flipY:true}}),cropped=await renderKeepsakesArtwork({bytes,spec,customization:{cropRect:{x:.5,y:0,width:.5,height:.5}}});
 assert.deepEqual(await pixel(horizontal.buffer,25,25),[0,255,0]);assert.deepEqual(await pixel(vertical.buffer,25,25),[0,0,255]);assert.deepEqual(await pixel(cropped.buffer,25,25),[0,255,0]);assert.deepEqual(await pixel(cropped.buffer,175,175),[0,255,0]);assert.equal(horizontal.sourceSha256,vertical.sourceSha256);
 for(const customization of [{imageScale:0},{flipX:'true'},{cropRect:{x:.8,y:0,width:.5,height:1}}])await assert.rejects(renderKeepsakesArtwork({bytes,spec,customization}),{code:'KEEPSAKES_ARTWORK_INVALID'});
});
test('browser layout and server print agree for crop, resized footprint and mirrored content',async()=>{
 const {createCanvas,loadImage}=await import('@napi-rs/canvas'),{drawPrintLayout}=await import('../src/utils/keepsakes-preview.js'),previous=globalThis.document;
 try{globalThis.document={createElement:()=>createCanvas(1,1)};const bytes=await quadrant(),image=await loadImage(bytes);
 for(const c of [{fit:'contain',imageScale:.5,flipX:true},{fit:'cover',zoom:1.5,imageScale:.75,x:.3,y:.6,flipY:true},{fit:'contain',cropRect:{x:.5,y:0,width:.5,height:.5}}]){
 const canvas=createCanvas(200,200);drawPrintLayout(canvas.getContext('2d'),image,spec,c);const actual=await renderKeepsakesArtwork({bytes,spec,customization:{...c,positionX:c.x,positionY:c.y}});
 for(const [x,y]of [[10,10],[80,80],[120,120],[180,180]]){const a=await pixel(actual.buffer,x,y),b=await pixel(canvas.toBuffer('image/png'),x,y);a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<5,JSON.stringify({c,x,y,a,b})));}
 }
 }finally{globalThis.document=previous;}
});
