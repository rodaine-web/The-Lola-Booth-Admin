import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {STAGING_SHOP_ORIGIN,isStagingShopHost,keepsakesPublicOrigin} from '../shared/keepsakes-host.js';
import {galleryOriginAllowed} from '../shared/environment-isolation.js';
test('staging shop resolves to the store and can never authorize production or Admin origins',async()=>{
 assert.equal(isStagingShopHost('stagingshop.thelolabooth.com'),true);assert.equal(isStagingShopHost('shop.thelolabooth.com'),false);assert.equal(isStagingShopHost('stagingshop.thelolabooth.com.evil.example'),false);
 assert.equal(keepsakesPublicOrigin({APP_ENV:'staging',GALLERY_PUBLIC_ORIGIN:'https://staginggallery.thelolabooth.com'}),'https://staginggallery.thelolabooth.com');
 assert.equal(galleryOriginAllowed('production',STAGING_SHOP_ORIGIN,'/api/keepsakes/catalogue'),false);
 const v=JSON.parse(await fs.readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.ok(v.redirects.some(r=>r.source==='/'&&r.destination==='/shop'&&r.has?.some(h=>h.type==='host'&&h.value==='stagingshop.thelolabooth.com')));
 assert.ok(v.headers.some(r=>r.has?.some(h=>h.value==='stagingshop.thelolabooth.com')&&r.headers.some(h=>h.key==='X-Robots-Tag'&&h.value.includes('noindex'))));
});

test('short private links preserve the original personal gallery token',async()=>{
 const config=JSON.parse(await fs.readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 const source='/p/:token([A-Za-z0-9_-]{43})';
 const rule=config.headers.find(rule=>rule.source===source);
 assert.deepEqual(rule.has,[{type:'host',value:'gallery\\.thelolabooth\\.com'}]);
 assert.equal(config.redirects.some(rule=>rule.source===source),false);
 const app=await fs.readFile(new URL('../src/App.jsx',import.meta.url),'utf8');
 assert.ok(app.includes('path="/p/:token" element={<PublicGallery accessType="p"/>}'));
 const headers=rule.headers;
 assert.ok(headers.some(header=>header.key==='Cache-Control'&&header.value.includes('no-store')));
});
