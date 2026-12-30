import test from 'node:test';
import assert from 'node:assert/strict';
import {speakerCorrections,confusions,mergeSpFixes,fixesForPrompt,fixKey} from '../lib/speakerFixes.js';

const raw=[
  {speaker:'מעיין',content:'אני חושבת שצריך לבדוק את התקציב של השנה'},
  {speaker:'רויטל',content:'בטח, נעבור על זה בישיבה הבאה בלי בעיה'},
  {speaker:'Speaker 3',content:'אפשר לשאול משהו קטן לפני שממשיכים'},
  {speaker:'רויטל',content:'כמובן תשאלי בבקשה כל דבר שרוצים'}];
const paras=[
  {speaker:'מעיין',text:'אני חושבת שצריך לבדוק את התקציב של השנה.'},
  {speaker:'דנה',text:'בטח, נעבור על זה בישיבה הבאה בלי בעיה.'},
  {speaker:'דנה',text:'אפשר לשאול משהו קטן לפני שממשיכים?'},
  {speaker:'רויטל',text:'כמובן, תשאלי בבקשה כל דבר שרוצים.'}];

test('תיקון דובר מזוהה, ותווית כללית וללא שינוי לא נספרות',()=>{
  const f=speakerCorrections(raw,paras);
  assert.equal(f.length,1);
  assert.deepEqual([f[0].was,f[0].now],['רויטל','דנה']);
});
test('פסקה שנמחקה לא שוברת את ההתאמה',()=>{
  const f=speakerCorrections(raw,paras.filter((_,i)=>i!==0));
  assert.equal(f.length,1);
});
test('ריכוז, מיזוג והגבלה',()=>{
  const f=speakerCorrections(raw,paras);
  assert.equal(confusions([...f,...f])[0].n,2);
  assert.equal(mergeSpFixes(f,f).length,1);
  assert.equal(mergeSpFixes([],Array.from({length:60},(_,i)=>({open:'x'+i,was:'a',now:'b'}))).length,40);
});
test('ל-Claude נשלחים רק תיקונים של האנשים בעבודה',()=>{
  const f=speakerCorrections(raw,paras);
  assert.equal(fixesForPrompt(f,['רויטל','דנה']).length,1);
  assert.equal(fixesForPrompt(f,['יוסי','דנה']).length,0);
  assert.ok(fixKey(f[0]).startsWith('sp|'));
});
