import {isKeepsakesShopHost,keepsakesPublicOrigin} from '../shared/keepsakes-host.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {keepsakesEnabled,keepsakesDiscoveryEnabled,keepsakesMode,keepsakesProviderAllowed,keepsakesEmailAllowed} from '../shared/keepsakes-environment.js';
import {keepsakesShippingPreset} from '../shared/keepsakes-shipping-presets.js';
import {shippoReadiness,shippoRequest} from '../server/src/services/shippo-service.js';
import {galleryOriginAllowed} from '../shared/environment-isolation.js';
test('production commerce and transactional email require explicit flags and matching live order mode',()=>{
 const live={APP_ENV:'production',KEEPSAKES_LIVE_ENABLED:'true',KEEPSAKES_LIVE_EMAILS_ENABLED:'true'};
 assert.equal(keepsakesEnabled({APP_ENV:'production'}),false);assert.equal(keepsakesDiscoveryEnabled({APP_ENV:'production'}),true,'Existing catalogue and booking-station previews remain available');assert.equal(keepsakesEnabled(live),true);assert.equal(keepsakesMode(live),'LIVE');
 assert.equal(keepsakesEmailAllowed('buyer@example.invalid','LIVE',live),true);assert.equal(keepsakesEmailAllowed('buyer@example.invalid','TEST',live),false);
 assert.equal(keepsakesEmailAllowed('buyer@example.invalid','LIVE',{...live,KEEPSAKES_LIVE_EMAILS_ENABLED:'false'}),false);
 const staging={APP_ENV:'staging',KEEPSAKES_LIVE_ENABLED:'true',KEEPSAKES_TEST_EMAIL_ALLOWLIST:'qa@example.invalid'};
 assert.equal(keepsakesMode(staging),'TEST');assert.equal(keepsakesEmailAllowed('other@example.invalid','TEST',staging),false);assert.equal(keepsakesEmailAllowed('QA@example.invalid','TEST',staging),true);assert.equal(keepsakesEmailAllowed('qa@example.invalid','LIVE',staging),false);
});
test('initial live release permits only verified in-house and edited digital routes',()=>{
 for(const provider of ['IN_HOUSE','DIGITAL_EDIT'])assert.equal(keepsakesProviderAllowed(provider,{APP_ENV:'production'}),true);
 for(const provider of ['LOB','PRODIGI','WHCC','GELATO','GELATO_OR_WHCC','DIGITAL'])assert.equal(keepsakesProviderAllowed(provider,{APP_ENV:'production'}),false);
 assert.equal(keepsakesProviderAllowed('LOB',{APP_ENV:'staging'}),true);
});
test('live Shippo requires live token and explicit production switches, and refuses test responses',async()=>{
 const keys=['APP_ENV','KEEPSAKES_LIVE_ENABLED','SHIPPO_LIVE_ENABLED','SHIPPO_LIVE_API_KEY','SHIPPO_TEST_API_KEY'],saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
 Object.assign(process.env,{APP_ENV:'production',KEEPSAKES_LIVE_ENABLED:'true',SHIPPO_LIVE_ENABLED:'true',SHIPPO_LIVE_API_KEY:'shippo_live_synthetic_only',SHIPPO_TEST_API_KEY:'shippo_test_synthetic_only'});
 assert.deepEqual(shippoReadiness(),{mode:'LIVE',configured:true});let calls=0;
 const response=await shippoRequest('/shipments/',{},async(url,options)=>{calls++;assert.equal(options.headers.Authorization,'ShippoToken shippo_live_synthetic_only');return new Response(JSON.stringify({test:false,object_id:'synthetic'}));});assert.equal(response.object_id,'synthetic');assert.equal(calls,1);
 await assert.rejects(shippoRequest('/shipments/',{},async()=>new Response(JSON.stringify({test:true}))),{code:'SHIPPO_MODE_MISMATCH'});
 process.env.SHIPPO_LIVE_ENABLED='false';await assert.rejects(shippoRequest('/shipments/',{},async()=>{throw Error('No network allowed');}),{code:'SHIPPO_NOT_CONFIGURED'});
 process.env.SHIPPO_LIVE_ENABLED='true';process.env.APP_ENV='staging';delete process.env.SHIPPO_TEST_API_KEY;assert.equal(shippoReadiness().configured,false);
 }finally{for(const k of keys)if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}
});
test('researched package estimates remain disabled until reviewed and cover each in-house product once',()=>{
 const config=keepsakesShippingPreset();assert.equal(config.enabled,false);assert.equal(config.origin.email,'info@thelolabooth.com');
 assert.deepEqual(config.profiles.map(p=>p.emptyWeightOz+p.unitWeightOz),[4,6,24,32]);
 const products=config.profiles.flatMap(p=>p.products);assert.equal(products.length,5);assert.equal(new Set(products).size,5);
 const other=keepsakesShippingPreset();config.profiles[0].unitWeightOz=999;assert.equal(other.profiles[0].unitWeightOz,3);
});
test('production storefront CORS cannot reach Admin or staging data',()=>{
 assert.equal(isKeepsakesShopHost('shop.thelolabooth.com','production'),true);assert.equal(isKeepsakesShopHost('shop.thelolabooth.com','staging'),false);assert.equal(isKeepsakesShopHost('stagingshop.thelolabooth.com','production'),false);assert.equal(keepsakesPublicOrigin({APP_ENV:'production'}),'https://gallery.thelolabooth.com');
 assert.equal(galleryOriginAllowed('production','https://shop.thelolabooth.com','/api/keepsakes/photos/collection'),true);
 assert.equal(galleryOriginAllowed('production','https://shop.thelolabooth.com','/api/analytics'),false);
 assert.equal(galleryOriginAllowed('staging','https://shop.thelolabooth.com','/api/keepsakes'),false);
 assert.equal(galleryOriginAllowed('production','https://stagingshop.thelolabooth.com','/api/keepsakes'),false);
});
