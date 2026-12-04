import assert from 'node:assert/strict';
import test from 'node:test';

test('WHCC supplier photo delivery rejects expired and forged links before reading storage',async()=>{
 process.env.INTEGRATION_SECRET_KEY='whcc-fixture-secret-used-only-for-tests';
 const {whccDraftPhoto}=await import('../server/src/services/keepsakes-whcc-editor.js');
 process.env.APP_ENV='staging';
 const now=Math.floor(Date.now()/1000);
 const request={draftId:'25014611-0bb6-44aa-aebf-f1df9495206a',revision:1,assetId:'a898cce9-10a2-4c35-a76c-70a89b6f592c',signature:'x'.repeat(43)};
 for(const expires of [now-5,now+60,now+3600]){
  await assert.rejects(whccDraftPhoto({...request,expires}),{code:'WHCC_PHOTO_UNAVAILABLE'});
 }
});
