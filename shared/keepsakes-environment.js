// Live commerce is opt-in. A live credential alone never enables a feature.
export const keepsakesMode=(config=process.env)=>config.APP_ENV==='production'?'LIVE':'TEST';
// Preserve the existing production catalogue/station preview independently of live commerce.
export const keepsakesDiscoveryEnabled=(config=process.env)=>config.APP_ENV==='production'||keepsakesEnabled(config);
export function keepsakesEnabled(config=process.env){return config.APP_ENV==='production'?config.KEEPSAKES_LIVE_ENABLED==='true':['staging','development','test'].includes(config.APP_ENV||config.NODE_ENV);}
export function keepsakesProviderAllowed(provider,config=process.env){return keepsakesMode(config)==='TEST'||['IN_HOUSE','DIGITAL_EDIT'].includes(provider);}
export function keepsakesEmailAllowed(email,mode,config=process.env){
 if(!keepsakesEnabled(config)||mode!==keepsakesMode(config))return false;
 if(mode==='LIVE')return config.KEEPSAKES_LIVE_EMAILS_ENABLED==='true';
 return String(config.KEEPSAKES_TEST_EMAIL_ALLOWLIST||'').toLowerCase().split(',').map(s=>s.trim()).includes(String(email).toLowerCase());
}
