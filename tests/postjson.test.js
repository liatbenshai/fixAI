import test from 'node:test';
import assert from 'node:assert/strict';
import {postJson} from '../lib/postJson.js';

const withFetch=async(seq,fn)=>{
  const orig=globalThis.fetch;let n=0;
  globalThis.fetch=async()=>{const r=seq[Math.min(n++,seq.length-1)];if(r instanceof Error)throw r;return {ok:r.status<400,status:r.status,json:async()=>r.body||{}};};
  try{return await fn(()=>n);}finally{globalThis.fetch=orig;}
};
const fast={delays:[1,1]};
test('postJson: עומס זמני (503) ואז הצלחה',async()=>{
  await withFetch([{status:503,body:{error:'x'}},{status:200,body:{ok:1}}],async calls=>{
    assert.deepEqual(await postJson('/x',{},fast),{ok:1});assert.equal(calls(),2);});
});
test('postJson: ניתוק רשת ואז הצלחה',async()=>{
  await withFetch([new TypeError('Failed to fetch'),{status:200,body:{ok:2}}],async()=>{
    assert.deepEqual(await postJson('/x',{},fast),{ok:2});});
});
test('postJson: שגיאה סופית (400/501) לא מנסה שוב',async()=>{
  await withFetch([{status:501,body:{error:'חסר מפתח'}}],async calls=>{
    await assert.rejects(()=>postJson('/x',{},fast),/חסר מפתח/);assert.equal(calls(),1);});
});
test('postJson: אחרי שלושה כשלים מחזירה את השגיאה',async()=>{
  await withFetch([{status:503,body:{error:'עמוס'}}],async calls=>{
    await assert.rejects(()=>postJson('/x',{},fast),/עמוס/);assert.equal(calls(),3);});
});
