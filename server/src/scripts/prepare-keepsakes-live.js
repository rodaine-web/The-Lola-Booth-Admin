import {pathToFileURL} from 'node:url';
import {query,transaction,pool} from '../db/pool.js';
import {writeAudit} from '../services/audit-service.js';
import {encryptSecretJson} from '../services/integration-secrets.js';
import {shippingConfiguration} from '../services/keepsakes-shipping-service.js';
import {shippoReadiness} from '../services/shippo-service.js';
import {KEEPSAKES_LIVE_PRICES,KEEPSAKES_DIGITAL_TAX_CHOICES,KEEPSAKES_DEFERRED_PRODUCTS} from '../../../shared/keepsakes-live-launch.js';
import {keepsakesShippingPreset} from '../../../shared/keepsakes-shipping-presets.js';

// Dry-run by default. This does not set feature flags, publish a Gallery, copy
// staging records, contact a provider, create orders or send communications.
export async function prepareKeepsakesLive({apply=false,digitalTaxCode=null,enableShipping=false,galleryIds=[]}={}){
 if(process.env.APP_ENV!=='production')throw Error('Run this release setup only in the production environment.');
 if(digitalTaxCode&&!KEEPSAKES_DIGITAL_TAX_CHOICES[digitalTaxCode])throw Error('Use an explicitly reviewed digital tax category.');
 if(apply&&!digitalTaxCode)throw Error('Confirm the digital tax category before applying launch settings.');
 if(enableShipping&&!shippoReadiness().configured)throw Error('Verify live Shippo configuration before enabling shipping.');
 const products=(await query('SELECT id,catalogue_key,provider,retail_cents,tax_code,variants,operational_config FROM keepsakes_products WHERE retired_at IS NULL AND catalogue_key=ANY($1::text[]) ORDER BY catalogue_key',[Object.keys(KEEPSAKES_LIVE_PRICES)])).rows;
 if(products.length!==8||products.some(p=>!['IN_HOUSE','DIGITAL_EDIT'].includes(p.provider)||!p.variants.length))throw Error('Apply and verify the product/variant migrations before release setup.');
 for(const p of products){if(p.retail_cents!=null&&p.retail_cents!==KEEPSAKES_LIVE_PRICES[p.catalogue_key])throw Error('An existing production price differs from the reviewed launch price: '+p.catalogue_key);}
 if(galleryIds.some(id=>!/^[-a-f0-9]{36}$/i.test(id))||new Set(galleryIds).size!==galleryIds.length)throw Error('Use unique reviewed Gallery identifiers.');
 const galleries=galleryIds.length?(await query('SELECT id,status FROM gallery_albums WHERE id=ANY($1::uuid[])',[galleryIds])).rows:[];
 if(galleries.length!==galleryIds.length||galleries.some(g=>g.status!=='PUBLISHED'))throw Error('Commerce setup requires the explicitly reviewed, already published galleries.');
 const sourceRows=(await query(`SELECT s.id,
 bool_or(a.kind IN('ORIGINAL','PROCESSED') AND NOT a.branded AND a.merchandise_eligible AND a.digital_eligible) original,
 bool_or(a.kind='BRANDED_STRIP' AND a.branded AND a.merchandise_eligible AND a.digital_eligible) strip
 FROM gallery_photo_sessions s JOIN gallery_session_assets a ON a.session_id=s.id JOIN gallery_media m ON m.id=a.media_id JOIN gallery_albums g ON g.id=s.album_id
 WHERE g.status='PUBLISHED' AND m.status='VISIBLE' GROUP BY s.id`)).rows;
 const sourceReady={'edited-photo':sourceRows.some(r=>r.original),'edited-strip':sourceRows.some(r=>r.strip),'edited-package':sourceRows.some(r=>r.original&&r.strip)};
 const shipping=(await query('SELECT config_ciphertext FROM keepsakes_shipping_config WHERE id=true')).rows[0];if(!shipping)throw Error('Shipping migration is missing.');
 const summary={applied:false,digitalTaxCode,digitalTaxChoices:KEEPSAKES_DIGITAL_TAX_CHOICES,prices:KEEPSAKES_LIVE_PRICES,deferredProducts:KEEPSAKES_DEFERRED_PRODUCTS,shippingAlreadyConfigured:!!shipping.config_ciphertext,enableShipping,reviewedGalleryCount:galleryIds.length,sourceReady};
 if(!apply)return summary;
 await transaction(async()=>{
  for(const product of products){
   const current=(await query('SELECT * FROM keepsakes_products WHERE id=$1 FOR UPDATE',[product.id])).rows[0];
   if(current.retail_cents!=null&&current.retail_cents!==KEEPSAKES_LIVE_PRICES[current.catalogue_key])throw Error('Production pricing changed during review.');
   const taxCode=current.provider==='DIGITAL_EDIT'?digitalTaxCode:'txcd_99999999';
   if(current.tax_code&&![taxCode,...(current.provider==='DIGITAL_EDIT'?['txcd_10505000']:[])].includes(current.tax_code))throw Error('Review the existing production tax category: '+current.catalogue_key);
   const operational={...current.operational_config,stockConfirmed:true,...(current.provider==='IN_HOUSE'?{productionReady:true}:{editingReady:true})};
   const active=current.provider==='DIGITAL_EDIT'?sourceReady[current.catalogue_key]:operational.stockUnits==null||operational.stockUnits>0;
   await query('UPDATE keepsakes_products SET retail_cents=$2,tax_code=$3,active=$4,verified=true,verified_at=now(),operational_config=$5,updated_at=now() WHERE id=$1',[current.id,KEEPSAKES_LIVE_PRICES[current.catalogue_key],taxCode,active,JSON.stringify(operational)]);
  }
  await query('UPDATE keepsakes_products SET active=false,updated_at=now() WHERE catalogue_key=ANY($1::text[])',[KEEPSAKES_DEFERRED_PRODUCTS]);
  const latest=(await query('SELECT * FROM keepsakes_shipping_config WHERE id=true FOR UPDATE')).rows[0];
  if(!latest.config_ciphertext){const preset=shippingConfiguration.parse({...keepsakesShippingPreset(),enabled:enableShipping});await query('UPDATE keepsakes_shipping_config SET enabled=$1,config_ciphertext=$2,revision=gen_random_uuid(),updated_at=now() WHERE id=true',[enableShipping,encryptSecretJson(preset)]);}
  for(const gallery of galleries){
   const current=(await query('SELECT status FROM gallery_albums WHERE id=$1 FOR UPDATE',[gallery.id])).rows[0];if(current.status!=='PUBLISHED')throw Error('Gallery publication changed during release review.');
   await query(`INSERT INTO keepsakes_gallery_settings(album_id,enabled,branded_merchandise,original_sales,product_ids) VALUES($1,true,true,false,$2) ON CONFLICT(album_id) DO NOTHING`,[gallery.id,products.map(p=>p.id)]);
  }
  // Existing shipping configuration requires its own explicit Admin review.
  await writeAudit({req:{user:null,headers:{}},action:'keepsakes_live_launch_configured',entity:'keepsakes',entityId:null,after:{...summary,applied:true,release:process.env.RAILWAY_GIT_COMMIT_SHA||null,existingShippingPreserved:!!latest.config_ciphertext}});
 });return {...summary,applied:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const digitalTaxCode=process.argv.find(v=>v.startsWith('--digital-tax-code='))?.split('=')[1]||null;
 try{console.log(JSON.stringify(await prepareKeepsakesLive({apply:process.argv.includes('--apply'),digitalTaxCode,enableShipping:process.argv.includes('--enable-shipping'),galleryIds:process.argv.filter(v=>v.startsWith('--gallery-id=')).map(v=>v.split('=')[1])})));}catch(error){console.error(error.message);process.exitCode=1;}finally{await pool.end();}
}
