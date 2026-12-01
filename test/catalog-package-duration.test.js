import test from 'node:test';import assert from 'node:assert/strict';
import {catalogDurationPatch,proposalCatalogPackage} from '../shared/catalog-package-duration.js';
import {packageEntitlementLabels} from '../shared/package-entitlements.js';
const row={included_hours:4,duration:4,pricing_profile:{experience:'360',serviceHours:4,featureLabels:['{hours} hours of guest-facing operation']}};
test('general Catalog hour changes update the structured pricing profile',()=>{
 const patch=catalogDurationPatch(row,{included_hours:6,duration:4});assert.equal(patch.pricing_profile.serviceHours,6);assert.equal(patch.duration,6);
 assert.deepEqual(packageEntitlementLabels(patch.pricing_profile),['6 hours of guest-facing operation']);assert.equal(row.pricing_profile.serviceHours,4);
 assert.equal(catalogDurationPatch({...row,included_hours:6,duration:6},{included_hours:6,duration:6}).pricing_profile.serviceHours,6);
 assert.equal(catalogDurationPatch(row,{duration:6,included_hours:4}).included_hours,6);
});
test('Pricing editor duration changes update general Catalog hours',()=>{
 const patch=catalogDurationPatch(row,{pricing_profile:{...row.pricing_profile,serviceHours:6}});assert.equal(patch.included_hours,6);assert.equal(patch.duration,6);
});
test('commercial selections use published profile duration instead of stale legacy fields',()=>{
 assert.equal(proposalCatalogPackage({...row,pricing_profile:{...row.pricing_profile,serviceHours:6}}).included_hours,6);
 assert.equal(proposalCatalogPackage({name:'legacy',included_hours:8}).included_hours,8);
});
test('rental, virtual, unchanged, and invalid durations retain their distinct rules',()=>{
 const audio={included_hours:24,duration:24,pricing_profile:{experience:'audio',rentalHours:24}};
 assert.equal(catalogDurationPatch(audio,{included_hours:48}).pricing_profile.rentalHours,48);
 assert.deepEqual(catalogDurationPatch(row,{name:'Renamed'}),{});
 assert.deepEqual(catalogDurationPatch({pricing_profile:{virtual:{duration:'DAY'}}},{duration:6}),{});
 for(const hours of [0,-1,1.5,25])assert.throws(()=>catalogDurationPatch(row,{included_hours:hours}),/whole number/);
});
