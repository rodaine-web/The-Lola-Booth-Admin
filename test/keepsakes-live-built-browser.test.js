import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {coreCatalogueView,KEEPSAKES_CORE_PRODUCTS} from '../shared/keepsakes-core-catalogue.js';
import {keepsakesShippingPreset} from '../shared/keepsakes-shipping-presets.js';
test('production-built shop, gallery and Admin shipping load with live labels and no external requests',{skip:process.env.KEEPSAKES_LIVE_BROWSER_TEST!=='true',timeout:120000},async()=>{
 const root=path.resolve('dist'),{chromium}=await import('playwright'),browser=await chromium.launch(),output=path.join(os.tmpdir(),'lola-live-build');await fs.mkdir(output,{recursive:true});
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg'};
 const products=coreCatalogueView(KEEPSAKES_CORE_PRODUCTS.map((p,i)=>({id:'product-'+i,catalogue_key:p.key,retail_cents:1500,active:['IN_HOUSE','DIGITAL_EDIT'].includes(p.route),verified:true,variants:[{id:'standard',label:'Standard'}]})));
 try{for(const width of [1440,390])for(const [host,pathname]of [['shop.thelolabooth.com','/shop'],['gallery.thelolabooth.com','/'],['admin.thelolabooth.com','/sales/keepsakes?tab=shipping']]){
 const page=await browser.newPage({viewport:{width,height:1100}}),errors=[],outbound=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.includes('/api/')){
   if(route.request().method()!=='GET'){outbound.push(url.pathname);return route.abort();}
   if(url.pathname.endsWith('/auth/me'))return route.fulfill({json:{user:{id:'synthetic-admin',name:'Synthetic Admin',roles:['OWNER'],permissions:['*']}}});
   if(url.pathname.endsWith('/keepsakes/catalogue'))return route.fulfill({json:{products}});
   if(url.pathname.endsWith('/keepsakes-admin/shipping/orders'))return route.fulfill({json:{orders:[]}});
   if(url.pathname.endsWith('/keepsakes-admin/shipping'))return route.fulfill({json:{configuration:keepsakesShippingPreset(),mode:'LIVE',configured:true,labels:[]}});
   if(url.pathname.endsWith('/keepsakes-admin'))return route.fulfill({json:{readiness:{mode:'LIVE'},orders:[],products:[],metrics:{}}});
   if(url.pathname.endsWith('/public/site')||url.pathname.endsWith('/public/staging/site'))return route.fulfill({json:{settings:{}}});
   return route.fulfill({json:[]});
  }
  if(url.hostname!==host){outbound.push(url.hostname);return route.abort();}
  let name=url.pathname.replace(/^\/customer-documents\//,'/');if(!path.extname(name))name='/index.html';const file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep))return route.abort();
  try{return route.fulfill({body:await fs.readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing fixture'});}
 });
 await page.goto('https://'+host+pathname);
 if(host.startsWith('shop.')){await page.getByRole('heading',{name:'The Complete Keepsake Collection',exact:true}).waitFor();assert.equal(await page.locator('.shop-product-strip a').count(),12);assert.doesNotMatch(await page.locator('body').innerText(),/sandbox checkout|test order/i);}
 if(host.startsWith('gallery.'))await page.getByRole('heading',{name:'Find My Photos',exact:true}).waitFor();
 if(host.startsWith('admin.')){await page.getByText('Live shipping · labels purchase real postage.',{exact:true}).waitFor();await page.getByText('Shipping settings and packaging',{exact:true}).click();await page.getByRole('button',{name:'Load researched starting profiles',exact:true}).click();assert.equal(await page.getByLabel('Sender email',{exact:true}).inputValue(),'info@thelolabooth.com');assert.equal(await page.getByText('Sandbox tracking test',{exact:true}).count(),0);}
 await page.screenshot({path:path.join(output,`${host.split('.')[0]}-${width}.png`),fullPage:true});assert.deepEqual(errors,[]);assert.deepEqual(outbound,[],'All providers and hosted data must remain intercepted');await page.close();
 }}finally{await browser.close();}
});
