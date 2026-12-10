import {AppError} from '../utils/errors.js';
import {keepsakesProviderAllowed} from '../../../shared/keepsakes-environment.js';

export const whccPrintProducts = Object.freeze({
 'metal-print': Object.freeze({
  productId:'metal-print',
  selections:Object.freeze({size:'4x6',surface:'white_high_gloss',display_options:'metal_easel_back'}),
 }),
 'premium-acrylic': Object.freeze({
  productId:'acrylic-block',
  selections:Object.freeze({size:'4x6',surface:'1in_acrylic_block'}),
 }),
});

async function whcc(path,body,request=fetch,idempotencyKey){
 const live=process.env.APP_ENV==='production';
 const key=live?process.env.WHCC_PRODUCTION_API_KEY:process.env.WHCC_TEST_API_KEY;
 if(!keepsakesProviderAllowed('WHCC'))throw new AppError('The WHCC credential is missing for this environment.',409,'WHCC_TEST_UNAVAILABLE');
 const response=await request((live?'https://apis.whcc.com/api/v1':'https://apis-stage.whcc.com/api/v1')+path,{
  method:body?'POST':'GET',
  headers:{Authorization:'Bearer '+key,'WHCC-API-Version':'2026-10',...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{}),...(body?{'Content-Type':'application/json'}:{})},
  body:body?JSON.stringify(body):undefined,
  signal:AbortSignal.timeout(12000),redirect:'error',
 });
 if([401,403].includes(response.status)){
  const scope=path.startsWith('/catalog/')?'catalogue':path==='/commerce/configured-products'?'configured-product creation':path==='/commerce/submissions/calculate'?'shipping quotes':'fulfillment';
  const host=live?'live':'test';
  const shape=response.headers.get('content-type')||'';
  const source=shape.includes('application/problem+json')?'WHCC application':'WHCC authorization gateway';
  throw new AppError(`${source} denied ${host} ${scope} access (${response.status}).`,502,'WHCC_ACCESS_DENIED');
 }
 if(!response.ok)throw new AppError(`WHCC rejected the request (${response.status}).`,502,'WHCC_EDITOR_FAILED');
 return response.json();
}
export const whccVerificationAddress=Object.freeze({
 name:'LOLA Checkout QA',addr1:'3005 Eagandale Place',city:'Eagan',state:'MN',zip:'55121',country:'US',
});

function validateWhccPrintQuote(quote,configuredProductId,quantity){
 const item=quote.items?.[0];
 if(quote.items?.length!==1||item.configuredProductId!==configuredProductId||item.quantity!==quantity)
  throw new AppError('WHCC returned a quote for a different project or quantity.',409,'WHCC_QUOTE_ITEM_MISMATCH');
 if(quote.validation?.isValidForSubmit!==true||item.isValidForOrder!==true){
  const codes=[...new Set((Array.isArray(item.validationSummary)?item.validationSummary:[])
   .filter(entry=>entry.level==='error'&&Number.isSafeInteger(entry.id)).map(entry=>entry.id))].slice(0,8);
  const suffix=codes.length?' (validation codes: '+codes.join(', ')+')':'';
  throw new AppError('WHCC has not accepted this project and shipping address for ordering'+suffix+'.',409,'WHCC_NOT_READY');
 }
 const shipping=quote.totalPrice?.subtotals?.shipping;
 const dollars=String(shipping?.value??'');
 if(shipping?.code!=='USD'||!/^\d{1,6}(?:\.\d{1,2})?$/.test(dollars))
  throw new AppError('WHCC did not return a USD shipping charge for this address.',409,'WHCC_SHIPPING_QUOTE_MISSING');
 const [whole,fraction='']=dollars.split('.');
 return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
function printPayload(configuredProductId,quantity,address){
 return {items:[{configuredProductId,quantity}],
  shipping:{type:'dropship',priority:'dropship_lowest_cost',address}};
}

function providerId(value){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(value)){
  throw new AppError('WHCC did not return a valid order reference.',502,'WHCC_REFERENCE_INVALID');
 }
 return value;
}

export async function checkWhccPrintCatalogue(productKey){
 const product=whccPrintProducts[productKey];
 if(!product)throw new AppError('This print has no verified WHCC mapping.',409,'WHCC_MAPPING_REQUIRED');
 await whcc('/catalog/products/'+product.productId);
}

async function buildWhccPrint(productKey, artworkUrl, reference, request){
 const product=Object.hasOwn(whccPrintProducts,productKey)&&whccPrintProducts[productKey];
 if(!product)throw new AppError('This print has no verified WHCC mapping.',409,'WHCC_MAPPING_REQUIRED');
 const result=await whcc('/commerce/configured-products',{
  configuredProducts:[{...product,images:[{url:artworkUrl}]}],
 },request,reference+'-configure');
 return result.items?.[0];
}

export async function configureWhccPrint(productKey, artworkUrl, reference, {request=fetch}={}){
 const item=await buildWhccPrint(productKey,artworkUrl,reference,request);
 return providerId(item?.configuredProductId);
}

async function waitForWhccPrint(configuredId,request){
 const path='/commerce/configured-products?ids='+configuredId;
 for(let attempt=0;attempt<4;attempt++){
  const result=await whcc(path,null,request);
  const item=result.items?.find(entry=>entry.configuredProductId===configuredId);
  if(item?.status==='ready')return;
  if(item?.status!=='processing'){
   const codes=(Array.isArray(item?.validationSummary)?item.validationSummary:[])
    .map(entry=>Number(entry.id)).filter(Number.isSafeInteger).slice(0,8);
   const details=codes.length?' (validation codes: '+codes.join(', ')+')':'';
   throw new AppError('WHCC could not prepare the shipping sample'+details+'.',409,'WHCC_NOT_READY');
  }
  if(attempt<3)await new Promise(resolve=>setTimeout(resolve,5000));
 }
 throw new AppError('WHCC is still processing the shipping sample. Retry verification shortly.',409,'WHCC_NOT_READY');
}

export async function prepareWhccPrintSubmission(configuredId, quantity, address, {request=fetch,productKey}={}){
 const payload=printPayload(providerId(configuredId),quantity,address);
 if(productKey)await waitForWhccPrint(configuredId,request);
 const quote=await whcc('/commerce/submissions/calculate',payload,request);
 const shippingCents=validateWhccPrintQuote(quote,configuredId,quantity);
 if(productKey){
  // Resolve the underlying WHCC product ID using the same trusted sample build as catalogue setup.
  const sample=await buildWhccPrint(productKey,
   'https://raw.githubusercontent.com/rodaine-web/The-Lola-Booth-Admin/24d5d3d263f9276018c4b5d51f3a8b218a3e95b1/public/brand/LOLA_Favicon_512.png',
   'lola-shipping-reference-'+productKey,request);
  if(quote.items[0].productId!==providerId(sample?.productId))
   throw new AppError('The WHCC shipping reference belongs to a different product.',409,'WHCC_QUOTE_PRODUCT_MISMATCH');
 }
 return {payload,shippingCents};
}

export async function submitWhccPrint(payload,reference,{request=fetch}={}){
 const result=await whcc('/commerce/submissions',payload,request,reference+'-submit');
 return providerId(result.id);
}

export function whccPrintAddress(address){
 if(address?.country!=='US')throw new AppError('Enter a US delivery address for this print.',422,'WHCC_SHIPPING_REQUIRED');
 return {name:address.name,addr1:address.address1,...(address.address2?{addr2:address.address2}:{}),
  city:address.city,state:address.state,zip:address.zip,country:address.country};
}

export async function readWhccPrintSubmission(id,{request=fetch}={}){
 id=providerId(id);
 const submission=await whcc('/commerce/submissions/'+id,null,request);
 if(['failed','cancelled','rejected'].includes(String(submission.status).toLowerCase())){
  throw new AppError('Review the WHCC submission status.',409,'WHCC_SUBMISSION_REVIEW');
 }
 const results=await whcc('/fulfillment/orders?sourceOrderId='+id,null,request);
 const orders=await Promise.all((results.items||[]).map(order=>{
  const path=order.links?.self?.match(/^\/api\/v1(\/fulfillment\/orders\/(?:FO_[A-Za-z0-9]{14}|\d{1,22}))$/)?.[1];
  return path?whcc(path,null,request):order;
 }));
 const tracking=orders.flatMap(order=>(order.shipments||[]).map(shipment=>({
  carrier:shipment.carrier,trackingNumber:shipment.trackingNumber,
 })));
 const states=orders.map(order=>String(order.status).toLowerCase());
 if(states.some(status=>['failed','cancelled','rejected','on_hold'].includes(status))){
  throw new AppError('Review the WHCC fulfillment status.',409,'WHCC_SUBMISSION_REVIEW');
 }
 const status=states.length&&states.every(state=>state==='delivered')?'COMPLETE':
  states.length&&states.every(state=>['shipped','delivered'].includes(state))?'SHIPPED':'SUBMITTED';
 return {status,tracking};
}
