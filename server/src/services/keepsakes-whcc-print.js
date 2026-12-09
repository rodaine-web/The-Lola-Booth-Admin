import {AppError} from '../utils/errors.js';
import {bookPayload, validateWhccBookQuote, whcc} from './keepsakes-whcc-editor.js';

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

function providerId(value){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(value)){
  throw new AppError('WHCC did not return a valid order reference.',502,'WHCC_REFERENCE_INVALID');
 }
 return value;
}

export async function configureWhccPrint(productKey, artworkUrl, reference, {request=fetch}={}){
 const product=Object.hasOwn(whccPrintProducts,productKey)&&whccPrintProducts[productKey];
 if(!product)throw new AppError('This print has no verified WHCC mapping.',409,'WHCC_MAPPING_REQUIRED');
 const result=await whcc('/commerce/configured-products',{
  configuredProducts:[{...product,images:[{url:artworkUrl}]}],
 },request,reference+'-configure');
 return providerId(result.items?.[0]?.configuredProductId);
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

export async function prepareWhccPrintSubmission(configuredId, quantity, address, {request=fetch}={}){
 const payload=bookPayload(providerId(configuredId),quantity,address);
 await waitForWhccPrint(configuredId,request);
 const quote=await whcc('/commerce/submissions/calculate',payload,request);
 const shippingCents=validateWhccBookQuote(quote,configuredId,quantity);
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
