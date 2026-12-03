import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedEventCaptures} from '../server/src/services/keepsakes-event-test-orders.js';

const assets=[
 ...['a','b','c','d'].map(id=>({id,albumId:'event',session_id:'strip',media_id:`media-${id}`})),
 {id:'other',albumId:'event',session_id:'another-strip'},
 {id:'outside',albumId:'other-event',session_id:'strip'},
];
const sample=count=>({album_id:'event',photo_count:count});

test('three-photo keepsake preserves the order chosen from four captures',()=>{
 assert.deepEqual(orderedEventCaptures(sample(3),['d','b','a'],assets).map(photo=>photo.mediaId),['media-d','media-b','media-a']);
});
test('one-photo keychain retains the chosen capture',()=>{
 assert.equal(orderedEventCaptures(sample(1),['c'],assets)[0].id,'c');
});
test('checkout rejects too few, duplicate, unknown or cross-session captures',()=>{
 for(const ids of [['a'],['a','a','c'],['a','b','missing'],['a','b','other'],['a','b','outside']]){
  assert.throws(()=>orderedEventCaptures(sample(3),ids,assets),{code:'KEEPSAKES_SELECTION_CHANGED'});
 }
});
