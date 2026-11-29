import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {keepsakesShippingPreset} from '../shared/keepsakes-shipping-presets.js';
test('manual whole-order shipping and dashboard prices work without Shippo credentials on desktop/mobile',{skip:process.env.KEEPSAKES_BROWSER_TEST!=='true',timeout:120000},async()=>{
 const vite=await createServer({configFile:false,root:process.cwd(),cacheDir:path.join(os.tmpdir(),'lola-manual-ui-cache'),plugins:[react(),{name:'manual-qa',configureServer(server){server.middlewares.use(async(req,res,next)=>{if(!req.url?.startsWith('/manual-qa'))return next();res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml(req.url,`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root" class="ka-admin"></div><script type="module">import React from'react';import{createRoot}from'react-dom/client';import Workflow from'/src/components/KeepsakesOrderWorkflow.jsx';import Shipping from'/src/components/KeepsakesShippingAdmin.jsx';import'/src/styles/keepsakes-admin.css';createRoot(document.getElementById('root')).render(location.pathname.endsWith('/settings')?React.createElement(Shipping,{canConfigure:true,canShip:true}):React.createElement(Workflow,{id:'12345678-1234-4234-8234-123456789012',canFulfill:true,canManage:true,onBack:()=>{},onChange:()=>{}}));</script></body></html>`));});}}],server:{host:'127.0.0.1',port:0}});let browser;
 try{await vite.listen();const {chromium}=await import('playwright');browser=await chromium.launch();const origin=`http://127.0.0.1:${vite.httpServer.address().port}`;
 for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:1000}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 const items=['Photo Keychain','Photo Magnet'].map(title=>({units:1,product:{title,retailCents:1299},variant:{label:'Standard'}}));
 const order={id:'12345678-1234-4234-8234-123456789012',mode:'LIVE',status:'FULFILLED',paid_at:'2026-11-29',snapshot:{items,shipping:{provider:'ADMIN_REFERENCE',parcels:[{itemIndices:[0,1]}]}}},jobs=items.map((item,i)=>({id:'job-'+i,item_index:i,provider:'IN_HOUSE',status:'FULFILLED',item,artwork:[]}));
 let shipment=null,config=keepsakesShippingPreset();
 await page.route(url=>url.pathname.startsWith('/api/'),async route=>{const req=route.request(),p=new URL(req.url()).pathname;let body={};
 if(req.method()!=='GET')writes.push({p,body:req.postDataJSON()});
 if(p.endsWith('/manual/delivered')){shipment.delivered_at='2026-11-29';jobs.forEach(j=>j.status='COMPLETE');order.status='COMPLETE';}
 else if(p.endsWith('/manual')){shipment={tracking:req.postDataJSON().tracking};jobs.forEach(j=>j.status='SHIPPED');order.status='SHIPPED';}
 else if(p.endsWith('/orders/'+order.id))body={order,manualShipment:shipment,contact:{email:'qa@example.invalid',shippingAddress:{name:'Synthetic',address1:'1 Test St',city:'Chicago',state:'IL',zip:'60601'}},packages:[{index:0,itemIndices:[0,1]}],fulfillments:jobs,events:[],emails:[],adjustments:[]};
 else if(p==='/api/keepsakes-admin/shipping'&&req.method()==='GET')body={configuration:config,configured:false,mode:'TEST',labels:[]};
 else if(p==='/api/keepsakes-admin/shipping'&&req.method()==='PUT'){config=req.postDataJSON();body={saved:true};}
 else if(p.endsWith('/shipping/orders'))body={orders:[]};
 else throw Error('Unexpected manual-shipping UI request '+p);
 return route.fulfill({json:body});});
 await page.goto(origin+'/manual-qa');await page.getByRole('heading',{name:'Ship manually',exact:true}).waitFor();
 assert.equal(await page.getByLabel('Carrier',{exact:true}).count(),1);
 for(const [label,value]of [['Carrier','USPS'],['Tracking number','SYNTHETIC123'],['HTTPS tracking link','https://example.invalid/tracking']])await page.getByLabel(label,{exact:true}).fill(value);
 await page.getByRole('checkbox',{name:'All in-house items are packed together and handed to the carrier.',exact:true}).check();await page.getByRole('button',{name:'Mark order shipped & notify customer',exact:true}).click();await page.getByRole('heading',{name:'Manual shipment',exact:true}).waitFor();assert.equal(writes.length,1);assert.equal(writes[0].body.tracking.trackingNumber,'SYNTHETIC123');
 await page.getByRole('checkbox',{name:'I checked carrier tracking and confirmed this package was delivered.',exact:true}).check();await page.getByRole('button',{name:'Confirm delivery & notify customer',exact:true}).click();await page.getByText('Delivery confirmed by Admin.',{exact:true}).waitFor();assert.equal(writes.length,2);await page.screenshot({path:path.join(os.tmpdir(),`lola-manual-shipment-${width}.png`),fullPage:true});
 await page.goto(origin+'/manual-qa/settings');await page.getByText('Shipping settings and packaging',{exact:true}).click();await page.getByLabel('Rate source',{exact:true}).selectOption('ADMIN_REFERENCE');await page.getByLabel('Shippo rate reference / date checked',{exact:true}).fill('Synthetic dashboard check');await page.getByRole('button',{name:'Add saved shipping rate',exact:true}).click();await page.getByLabel('Maximum packed weight (oz)',{exact:true}).fill('16');await page.getByLabel('Shipping charge ($)',{exact:true}).fill('6.50');await page.getByLabel('Destination states (optional, comma separated)',{exact:true}).fill('IL, IN');await page.getByRole('checkbox',{name:'Use saved checkout rates for in-house orders',exact:true}).check();await page.getByRole('button',{name:'Save shipping configuration',exact:true}).click();await page.getByText('Shipping settings saved. New quotes use the updated settings.',{exact:true}).waitFor();assert.equal(config.referenceRates[0].amountCents,650);assert.deepEqual(config.referenceRates[0].states,['IL','IN']);assert.equal(config.enabled,true);assert.equal(writes.some(w=>/rate$|label$/.test(w.p)),false);
 assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await page.screenshot({path:path.join(os.tmpdir(),`lola-reference-rates-${width}.png`),fullPage:true});await page.close();
 }
 }finally{await browser?.close();await vite.close();}
});
