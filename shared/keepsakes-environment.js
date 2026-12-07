// Live commerce is opt-in. A live credential alone never enables a feature.
export const keepsakesMode=(config=process.env)=>config.APP_ENV==='production'?'LIVE':'TEST';
// Preserve the existing production catalogue/station preview independently of live commerce.
export const keepsakesDiscoveryEnabled=(config=process.env)=>config.APP_ENV==='production'||keepsakesEnabled(config);
export function keepsakesEnabled(config=process.env){return config.APP_ENV==='production'?config.KEEPSAKES_LIVE_ENABLED==='true':['staging','development','test'].includes(config.APP_ENV||config.NODE_ENV);}
export function eventKeepsakesLiveEnabled(config=process.env){
 return config.APP_ENV==='production'&&keepsakesEnabled(config)&&config.KEEPSAKES_EVENT_LIVE_ENABLED==='true'
  &&config.KEEPSAKES_EVENT_LOB_LIVE_ENABLED==='true'&&/^live_(?!pub)[A-Za-z0-9_]+$/.test(config.LOB_LIVE_API_KEY||'');
}
export function eventKeepsakesEnabled(config=process.env){
 return config.APP_ENV==='staging'||(config.APP_ENV==='test'&&config.NODE_ENV==='test'&&config.KEEPSAKES_EVENT_TEST_ENABLED==='true')||eventKeepsakesLiveEnabled(config);
}
export function keepsakesProviderAllowed(provider,config=process.env){
 if(provider==='WHCC')return config.APP_ENV==='staging'?Boolean(config.WHCC_TEST_API_KEY):
  config.APP_ENV==='production'&&config.KEEPSAKES_WHCC_PRINT_LIVE_ENABLED==='true'&&config.KEEPSAKES_WHCC_LIVE_ENABLED==='true'&&Boolean(config.WHCC_PRODUCTION_API_KEY);
 return keepsakesMode(config)==='TEST'||['IN_HOUSE','DIGITAL_EDIT'].includes(provider)||provider==='LOB'&&eventKeepsakesLiveEnabled(config);}
export function keepsakesEmailAllowed(email,mode,config=process.env){
 if(!keepsakesEnabled(config)||mode!==keepsakesMode(config))return false;
 if(mode==='LIVE')return config.KEEPSAKES_LIVE_EMAILS_ENABLED==='true';
 return String(config.KEEPSAKES_TEST_EMAIL_ALLOWLIST||'').toLowerCase().split(',').map(s=>s.trim()).includes(String(email).toLowerCase());
}
