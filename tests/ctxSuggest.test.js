import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestContexts,suggKey,approvePatch} from '../lib/ctxSuggest.js';
const valid=new Set(['באר','תלית','עורך']);
const isWord=w=>valid.has(w)?true:false;
const R=[
  {id:1,wrong:'באר',right:'בר',source:'edit',mode:'learn',fixed:5,kept:0,contexts:{'a:אילן שיבא':{fixed:2,kept:0},'b:הם וגם':{fixed:1,kept:0}}},
  {id:2,wrong:'מועץ',right:'מועצת',source:'edit',mode:'learn',fixed:5,kept:0,contexts:{'a:עיר':{fixed:3,kept:0}}},            // לא מילה תקינה
  {id:3,wrong:'תלית',right:'טלית',source:'edit',mode:'learn',fixed:3,kept:0,contexts:{'a:x':{fixed:2,kept:1}}},             // הושאר באותו הקשר
  {id:4,wrong:'עורך',right:'עורכת',source:'edit',mode:'learn',fixed:3,kept:0,contexts:{'a:דין':{fixed:2,kept:0,mode:'always'}}}, // כבר הוגדר
];
test('suggests only recurring contexts of valid words that were never kept',()=>{
  const s=suggestContexts(R,isWord);
  assert.deepEqual(s.map(x=>[x.id,x.key]),[[1,'a:אילן שיבא']]);
  assert.equal(suggestContexts(R,isWord,[suggKey(R[0],'a:אילן שיבא')]).length,0);   // נדחה
});
test('approval only changes the chosen context',()=>{
  const p=approvePatch(R[0],'a:אילן שיבא');
  assert.equal(p.contexts['a:אילן שיבא'].mode,'always');assert.equal(p.contexts['b:הם וגם'].mode,undefined);
});
