import test from 'node:test';
import assert from 'node:assert';
import {stripAll} from '../lib/engine.js';
import {learnFromPair,makeLearnFn,mergeContexts,ruleKey} from '../lib/learn.js';

const base='הכסף הושאר בבנק. ההצעה הושאר פה אחד. התיק הושאר אצלו. הסעיף הושאר פה אחד. המפתח הושאר בבית. החוק הושאר פה אחד.';
const fin ='הכסף הושאר בבנק. ההצעה אושר פה אחד. התיק הושאר אצלו. הסעיף אושר פה אחד. המפתח הושאר בבית. החוק אושר פה אחד.';

test('learns the context of a fix and counts kept outside it',()=>{
  const L=learnFromPair(base,fin,[]);
  const c=L.candidates.find(x=>x.wrong==='הושאר');
  assert.strictEqual(c.count,3);
  assert.strictEqual(c.ctx['a:פה אחד'],3);
  const k=ruleKey('הושאר','אושר');
  assert.strictEqual(L.kept[k],3);                 // general: kept 3 times
  assert.ok(!(L.ctxKept[k]||{})['a:פה אחד']);      // never kept in this context
});

test('context rule fixes only in context',()=>{
  const L=learnFromPair(base,fin,[]);
  const c=L.candidates[0], k=ruleKey(c.wrong,c.right);
  const rule={id:'r1',wrong:c.wrong,right:c.right,fixed:c.count,kept:L.kept[k],mode:'learn',
    contexts:mergeContexts({},c.ctx,L.ctxKept[k])};
  const fn=makeLearnFn([rule]); const ls={auto:0,flag:0};
  const out=stripAll(fn('הכסף הושאר בבנק. ההצעה הושאר פה אחד, והתיק הושאר אצלו.',ls));
  assert.strictEqual(out,'הכסף הושאר בבנק. ההצעה אושר פה אחד, והתיק הושאר אצלו.');
  assert.strictEqual(ls.auto,1);
});

test('manual context rule works immediately',()=>{
  const fn=makeLearnFn([{id:'m',wrong:'הושאר',right:'אושר',source:'context',mode:'learn',fixed:0,kept:0,
    contexts:{'a:פה אחד':{fixed:0,kept:0,mode:'always'}}}]);
  const ls={auto:0,flag:0};
  assert.strictEqual(stripAll(fn('זה הושאר פה אחד. זה הושאר שם.',ls)),'זה אושר פה אחד. זה הושאר שם.');
});

test('kept in a context weakens a strong general rule there',()=>{
  const fn=makeLearnFn([{id:'g',wrong:'את',right:'עת',fixed:9,kept:0,mode:'learn',
    contexts:{'b:אני רואה':{fixed:0,kept:4}}}]);
  const ls={auto:0,flag:0};
  assert.strictEqual(stripAll(fn('בכל את. אני רואה את זה.',ls)),'בכל עת. אני רואה את זה.');
});

test('existing context gains kept when the word stays in that context',()=>{
  const rules=[{id:'1',wrong:'הושאר',right:'אושר',fixed:3,kept:0,contexts:{'a:פה אחד':{fixed:3,kept:0}}}];
  const L=learnFromPair('ההצעה הושאר פה אחד','ההצעה הושאר פה אחד',rules);
  assert.strictEqual(L.ctxKept[ruleKey('הושאר','אושר')]['a:פה אחד'],1);
});

test('a word fixed only in one context is not flagged elsewhere',()=>{
  const fn=makeLearnFn([{id:'r',wrong:'הושאר',right:'אושר',fixed:3,kept:2,mode:'learn',
    contexts:{'a:פה אחד':{fixed:3,kept:0},'b:ההצעה':{fixed:1,kept:0}}}]);
  const ls={auto:0,flag:0};
  fn('ההצעה הושאר פה אחד. הכסף הושאר בבנק.',ls);
  assert.deepStrictEqual(ls,{auto:1,flag:0});
});

// כלל הקשר שהמשתמשת כותבת בעצמה: "תלש" ← "תלש" רק כשאחריה "דף"
import {ctxMatch as _cm,tokens as _tk} from '../lib/learn.js';
import _t from 'node:test';import _a from 'node:assert/strict';
_t('custom context: only when next word matches',()=>{
  _a.ok(_cm('a:דף',_tk('הוא'),_tk('דף ממחברת')));
  _a.ok(!_cm('a:דף',_tk('הוא'),_tk('ספר ממחברת')));
  _a.ok(_cm('c:הוא|דף',_tk('אז הוא'),_tk('דף ממחברת')));
  _a.ok(!_cm('c:הוא|דף',_tk('אז היא'),_tk('דף ממחברת')));
});
