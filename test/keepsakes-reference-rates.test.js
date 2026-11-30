import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {referenceRate,referenceShippingRate} from '../server/src/services/keepsakes-reference-rates.js';
const row=(id,maxWeightOz,amountCents,states=[])=>({id,carrier:'USPS',service:'Ground Advantage',maxWeightOz,amountCents,states});
test('saved dashboard rates charge the whole package once and prefer a covered state and weight band',()=>{
 const config={referenceNote:'Synthetic dashboard reference',referenceRates:[row('national8',8,500),row('national16',16,700),row('illinois16',16,650,['IL']),row('national32',32,1000)]};
 const payload=(weight,state='IL',country='US')=>({address_to:{state,country},parcels:[{weight:String(weight)}]});
 assert.equal(referenceShippingRate(payload(7),config).cents,650);
 assert.equal(referenceShippingRate(payload(7,'WI'),config).cents,500);
 assert.equal(referenceShippingRate(payload(15,'WI'),config).cents,700);
 assert.equal(referenceShippingRate(payload(25),config).cents,1000);
 assert.equal(referenceShippingRate(payload(7),config).source,'ADMIN_REFERENCE');
 for(const p of [payload(33),payload(1,'ON','CA'),payload(NaN)])assert.throws(()=>referenceShippingRate(p,config),{code:'SHIPPO_REFERENCE_RATE_REQUIRED'});
 assert.equal(referenceRate.safeParse(row('bad',8,0)).success,false);
 assert.equal(referenceRate.safeParse(row('bad',8,1.5)).success,false);
});
test('production Gallery root is not redirected to the client code screen; private gallery routes are preserved',()=>{
 const config=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.equal(config.redirects.some(d=>d.source==='/'&&d.destination==='/gallery'&&d.has?.some(h=>h.value==='gallery.thelolabooth.com')),false);
 const app=fs.readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');assert.match(app,/path="\/gallery\/:type\/:token"/);assert.match(app,/element={<GalleryHome\/>}/);
});
