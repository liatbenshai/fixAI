import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixesFromEdits,mergeFixes} from '../lib/crossFix.js';

test('תיקונים שעשית מוצעים כזוגות טעות ← תיקון', async()=>{
  globalThis.fetch=globalThis.fetch||(async()=>({ok:false}));
  const fixes=await fixesFromEdits({
    baseline:'המועץ עיר קיבל את ההחלטה על התקציב השנתי',learnedFrom:null,
    paras:[{speaker:null,text:'המועצת עיר קיבל את ההחלטה על התקציב השנתי'}],settings:{}});
  assert.ok(fixes.some(f=>f.wrong.includes('עיר')||f.right.includes('מועצת')),JSON.stringify(fixes));
});
test('מיזוג מסיר כפילויות', ()=>{
  const a={wrong:'א',right:'ב'};
  assert.equal(mergeFixes([a],[{...a}]).length,1);
});
