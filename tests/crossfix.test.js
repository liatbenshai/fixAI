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
test('מילים תלויות הקשר (את/אתה, כל/העיקר) לא מוצעות כתיקון גורף', async()=>{
  const {isContextFix,withoutContextFixes}=await import('../lib/crossFix.js');
  assert.equal(isContextFix('את','אתה'),true);
  assert.equal(isContextFix('כל','העיקר'),true);
  const left=withoutContextFixes([{wrong:'את',right:'אתה'},{wrong:'כל',right:'העיקר'},{wrong:'מועץ',right:'מועצת'}]);
  assert.deepEqual(left.map(f=>f.wrong),['מועץ']);
});
