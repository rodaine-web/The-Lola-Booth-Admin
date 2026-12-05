import {z} from 'zod';
import {AppError} from '../utils/errors.js';
import {assertKeepsakesManager} from './keepsakes-admin-service.js';
const pathPart=value=>{if(!/^[a-zA-Z0-9_.,×x-]{1,400}$/.test(value||''))throw new AppError('Choose a product from the supplier catalogue.',422,'SUPPLIER_PRODUCT_INVALID');return encodeURIComponent(value);};
async function read(provider,path,{body,request=fetch}={}){
 const live=process.env.APP_ENV==='production';
 const whcc=provider==='WHCC',key=whcc?(live?process.env.WHCC_PRODUCTION_API_KEY:process.env.WHCC_TEST_API_KEY):process.env.GELATO_API_KEY;
 if(!key)throw new AppError(`${whcc?'WHCC':'Gelato'} credentials are not configured.`,409,'SUPPLIER_NOT_CONFIGURED');
 // No order creation endpoint is exposed here. WHCC uses the host and credential for the current environment.
 const base=whcc?(live?'https://apis.whcc.com/api':'https://apis-stage.whcc.com/api'):'https://product.gelatoapis.com';
 const response=await request(base+path,{method:body?'POST':'GET',headers:{...(whcc?{Authorization:'Bearer '+key,'WHCC-API-Version':'2026-10'}:{'X-API-KEY':key}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new AppError(`${provider} catalogue request failed (${response.status}). Check the key and product access.`,502,'SUPPLIER_CATALOGUE_ERROR');
 return response.json();
}
export async function premiumSupplierCatalogue(provider,options,user,{request=fetch}={}){
 assertKeepsakesManager(user);if(!['WHCC','GELATO'].includes(provider))throw new AppError('Supplier unavailable.',404,'NOT_FOUND');
 let data;
 if(provider==='WHCC')data=await read(provider,options.product?'/v1/catalog/products/'+pathPart(options.product):'/v1/catalog/products?limit=200'+(options.cursor?'&cursor='+encodeURIComponent(options.cursor):''),{request});
 else if(options.product){const suffix=options.operation==='PRICES'?'/prices?country=US&currency=USD'+(options.pageCount?'&pageCount='+options.pageCount:''):options.operation==='COVER'?'/cover-dimensions?pageCount='+options.pageCount:'';if(options.operation==='COVER'&&!options.pageCount)throw new AppError('Select a supported page count first.',422,'SUPPLIER_PAGE_COUNT_REQUIRED');data=await read(provider,'/v3/products/'+pathPart(options.product)+suffix,{request});}
 else if(options.catalog)data=await read(provider,'/v3/catalogs/'+pathPart(options.catalog)+(options.search?'/products:search':''),{request,...(options.search?{body:{limit:50,offset:options.offset||0,attributeFilters:{}}}:{})});
 else data=await read(provider,'/v3/catalogs',{request});
 return {provider,readOnly:true,checkedAt:new Date().toISOString(),data};
}


function assertWhccQualificationEnvironment(){
 if(!['staging','production'].includes(process.env.APP_ENV))
  throw new AppError('WHCC qualification requires a hosted environment.',404,'NOT_FOUND');
}

const productConfigurations=[
 {ref:'metal-print',size:'4x6',title:'4×6 Metal Print with easel',
  defaultSelections:{display_options:'metal_easel_back',surface:'white_high_gloss'}},
 {ref:'acrylic-block',size:'4x6',title:'4×6 WHCC Acrylic Block (inkjet behind acrylic)',
  defaultSelections:{surface:'1in_acrylic_block'}},
 {ref:'hardcover-book',size:'8x8',title:'8×8 Hardcover Photo Book'},
 {ref:'album',size:'10x10',title:'10×10 Event Album'},
];

export async function whccQualificationCatalogue(user,{request=fetch}={}){
 assertKeepsakesManager(user);
 assertWhccQualificationEnvironment();
 const products=await Promise.all(productConfigurations.map(async product=>{
  try{
   const details=await read('WHCC','/v1/catalog/products/'+product.ref,{request});
   const fields=(details.configuration?.fields||[]).map(field=>({
    field:field.field,label:field.label||field.field,
    values:(field.values||[]).filter(value=>value.enabled===true).map(value=>({id:value.id,label:value.label||value.name||value.id})),
   }));
   return {...product,completion:details.completion,fields};
  }catch(error){return {...product,error:error.message};}
 }));
 return {products};
}

export async function qualifyWhccConfiguration(raw,user,{request=fetch}={}){
 assertKeepsakesManager(user);
 assertWhccQualificationEnvironment();
 const input=z.object({ref:z.enum(['metal-print','acrylic-block','hardcover-book','album']),selections:z.record(z.string().regex(/^[a-z0-9_]{1,80}$/),z.string().min(1).max(100))}).strict().parse(raw);
 const product=productConfigurations.find(item=>item.ref===input.ref);
 const selections={...product.defaultSelections,...input.selections,size:product.size};
 if(input.ref==='metal-print'){
  const details=await read('WHCC','/v1/catalog/products/metal-print',{request});
  const attachedEasel=details.configuration?.fields?.some(field=>field.values?.some(value=>
   value.enabled===true&&value.id===selections[field.field]&&/easel/i.test([value.id,value.label,value.name].join(' '))
  ));
  if(!attachedEasel)throw new AppError('Select a supported easel option for this metal print.',422,'WHCC_EASEL_REQUIRED');
 }
 const result=await read('WHCC','/v1/catalog/products/'+input.ref+'/explorer',{body:{selections,quantity:1},request});
 return {ref:input.ref,selections,status:result.status,price:result.price,invalid:result.invalid,missing:result.missing,createItem:result.createItem};
}
