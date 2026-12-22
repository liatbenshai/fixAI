import test from 'node:test';
import assert from 'node:assert';
import {runPipeline,stripAll} from '../lib/engine.js';
import {learnFromPair,makeLearnFn,ruleAction,confidence,contentOfLines,contentOfText} from '../lib/learn.js';

const raw=`Speaker 1: (0:00) : שלום, אני מגיש את הטבעה לבית המשפט.
Speaker 2: (0:05) : כן, הטבעה הוגשה אתמול לבית המשפת.
Speaker 1: (0:09) : ואת הטבעה עצמה כתב עורך הדין כהן, נכון?`;
const final=`דובר 1:\tשלום, אני מגיש את התביעה לבית המשפט.
דובר 2:\tכן, התביעה הוגשה אתמול לבית המשפט.
דובר 1:\tואת התביעה עצמה כתב עורך הדין כהן, נכון?`;

test('learns substitutions from a pair',()=>{
  const r=runPipeline(raw,{opts:{},year:'2026'});
  const L=learnFromPair(contentOfLines(r.baseline),contentOfText(final),[]);
  const m=Object.fromEntries(L.candidates.map(c=>[c.wrong,[c.right,c.count]]));
  assert.deepStrictEqual(m['הטבעה'],['התביעה',3]);
  assert.deepStrictEqual(m['המשפת'],['המשפט',1]);
  assert.strictEqual(L.candidates.length,2);
});

test('counts fixed and kept for existing rules',()=>{
  const rules=[{id:'1',wrong:'הטבעה',right:'התביעה',fixed:2,kept:0},{id:'2',wrong:'כהן',right:'כוהן',fixed:1,kept:0}];
  const r=runPipeline(raw,{opts:{},year:'2026'});
  const L=learnFromPair(contentOfLines(r.baseline),contentOfText(final),rules);
  assert.strictEqual(L.fixed['הטבעה\u0001התביעה'],3);
  assert.strictEqual(L.kept['כהן\u0001כוהן'],1);
});

test('auto applies confident rules, flags weak ones',()=>{
  const rules=[{id:'a',wrong:'הטבעה',right:'התביעה',fixed:5,kept:0},{id:'b',wrong:'המשפת',right:'המשפט',fixed:1,kept:0}];
  assert.strictEqual(ruleAction(rules[0]),'auto');
  assert.strictEqual(ruleAction(rules[1]),'flag');
  const r=runPipeline(raw,{opts:{},year:'2026',learnFn:makeLearnFn(rules)});
  const txt=r.lines.map(l=>stripAll(l.content)).join('\n');
  assert.ok(txt.includes('את התביעה לבית'));
  assert.ok(txt.includes('המשפת'));
  assert.ok(r.lines[1].content.includes('fbהמשפת'));
  // the baseline stays untouched, so learning is measured against it
  assert.ok(contentOfLines(r.baseline).includes('הטבעה'));
  assert.strictEqual(r.report['תיקונים שנלמדו והוחלו'],3);
});

test('numbers and unclear are not learned',()=>{
  const L=learnFromPair('הוא אמר משהו ביום שלישי','הוא אמר [לא ברור] ביום 3',[]);
  assert.strictEqual(L.candidates.length,0);
});

test('quoted word and acronym boundaries',()=>{
  const fn=makeLearnFn([{id:'x',wrong:'ד',right:'די',fixed:9,kept:0}]);
  const ls={auto:0,flag:0};
  assert.strictEqual(stripAll(fn('עו"ד כהן',ls)),'עו"ד כהן');
  const fn2=makeLearnFn([{id:'y',wrong:'טבעה',right:'תביעה',fixed:9,kept:0}]);
  assert.strictEqual(stripAll(fn2("הוא אמר 'טבעה' וזהו.",ls)),"הוא אמר 'תביעה' וזהו.");
});

test('confidence drops when the word is kept',()=>{
  assert.ok(confidence({fixed:3,kept:20})<0.25);
  assert.strictEqual(ruleAction({fixed:3,kept:20}),'off');
});

test('learns a phrase with digits (word + number), but not plain number formatting',()=>{
  const L=learnFromPair('הסכום מיליון 200 שקל ועוד ששים 40 בקרן','הסכום 1.200 מיליון שקל ועוד 60/40 בקרן',[]);
  const m=Object.fromEntries(L.candidates.map(c=>[c.wrong,c.right]));
  assert.strictEqual(m['מיליון 200'],'1.200 מיליון');
  assert.strictEqual(m['ששים 40'],'60/40');
  const N=learnFromPair('היו שלושה כבאים','היו 3 כבאים',[]);
  assert.strictEqual(N.candidates.length,0);
});

import {looksLikeSpellFix} from '../lib/learn.js';
test('ניסוח מחדש באותו אורך לא נלמד כתיקוני כתיב (להגיד לך ← תגיד לי)',()=>{
  const L=learnFromPair('אני רוצה להגיד לך תקשיב טוב','אני רוצה לומר לי תקשיב טוב',[]);
  assert.ok(!L.candidates.some(c=>c.wrong==='לך'),'לך לא נלמדה');
  assert.ok(!looksLikeSpellFix('לך','לי'));
  assert.ok(looksLikeSpellFix('מועץ','מועצה'));
});
test('מילה קצרה ותקינה לא מסומנת לפי כלל אוטומטי, אבל כן לפי כלל ידני',()=>{
  const r={id:'1',wrong:'לך',right:'לו',source:'learned',fixed:1,kept:0,contexts:{'b:להגיד':{fixed:1,kept:0}}};
  const isWord=w=>w==='לך';
  const f=makeLearnFn([r],undefined,{isWord});
  assert.strictEqual(f('להגיד לך תקשיב',{auto:0,flag:0}),'להגיד לך תקשיב');
});

test('adjacent fixed words are learned word by word',()=>{
  const L=learnFromPair('הוא הגיש בטבעה ובטבעה','הוא הגיש בתביעה ובתביעה',[]);
  const w=L.candidates.map(c=>c.wrong);
  assert.ok(!w.some(x=>x.includes(' ')),'no phrase rule: '+w);
  assert.ok(w.length>=1);
});
