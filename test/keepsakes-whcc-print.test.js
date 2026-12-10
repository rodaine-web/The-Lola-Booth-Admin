import test from 'node:test';
import assert from 'node:assert/strict';

test('WHCC metal and acrylic use verified mappings and quote exact quantities before dispatch', async () => {
 process.env.APP_ENV = 'test';
 process.env.WHCC_TEST_API_KEY = 'synthetic-key';
 const {configureWhccPrint,prepareWhccPrintSubmission,submitWhccPrint,whccPrintAddress} =
  await import('../server/src/services/keepsakes-whcc-print.js');
 process.env.APP_ENV = "staging";
 const calls = [];
 const request = async (url, init) => {
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({url, ...init, body});
  if (init.method === 'GET') {
   assert.equal(new URL(url).searchParams.get('ids'),'configured-1');
   return {ok:true,json:async()=>({items:[{configuredProductId:'configured-1',status:'ready'}]})};
  }
  const data = url.endsWith('configured-products') ? {items:[{configuredProductId:'configured-1',
   productId:body.configuredProducts[0].productId==='metal-print'?'opaque-metal':'opaque-acrylic'}]} :
   url.endsWith('calculate') ? {
    items:[{configuredProductId:'configured-1',productId:'opaque-metal',quantity:2,isValidForOrder:true}],
    validation:{isValidForSubmit:true},
    totalPrice:{subtotals:{shipping:{value:10.25,code:'USD'}}},
   } : {id:'submitted-1'};
  return {ok:true,json:async()=>data};
 };
 const artwork='https://stagingapi.thelolabooth.com/api/keepsakes/artwork/synthetic';
 assert.equal(await configureWhccPrint('metal-print',artwork,'order-1',{request}),'configured-1');
 await configureWhccPrint('premium-acrylic',artwork,'order-2',{request});
 assert.equal(calls[0].body.configuredProducts[0].selections.display_options,'metal_easel_back');
 assert.equal(calls[1].body.configuredProducts[0].selections.surface,'1in_acrylic_block');
 const address=whccPrintAddress({country:'US',address1:'100 Example St',address2:'Unit 2',state:'IL',zip:'60601',city:'Chicago',name:'QA'});
 const {payload,shippingCents}=await prepareWhccPrintSubmission('configured-1',2,address,{request,productKey:'metal-print'});
 await assert.rejects(prepareWhccPrintSubmission('configured-1',2,address,{request,productKey:'premium-acrylic'}),{code:'WHCC_QUOTE_PRODUCT_MISMATCH'});
 assert.equal(shippingCents,1025);
 assert.equal(payload.shipping.address.addr2,'Unit 2');
 await assert.rejects(prepareWhccPrintSubmission('configured-1',1,address,{request}),{code:'WHCC_QUOTE_ITEM_MISMATCH'});
 assert.equal(await submitWhccPrint(payload,'order-1',{request}),'submitted-1');
 assert.equal(calls.at(-1).headers['Idempotency-Key'],'order-1-submit');
 assert.ok(calls.every(call=>call.url.startsWith('https://apis-stage.whcc.com/')));
});
