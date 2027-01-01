import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChanges,toCsv,diagnoseFixes,diagnosisText} from '../lib/fixExport.js';
const raw='דובר 1: (00:01) אה אנחנו הסכמנו שבעה אנשים הלכו לועדה\nדובר 2: כן כן בסדר גמור';
const baseline='אנחנו הסכמנו 7 אנשים הלכו לוועדה כן, כן בסדר גמור';
const final='אנחנו הסכמנו שבעה אנשים הלכו לוועדה כן כן בסדר גמורה ומיד';
const rules=[{wrong:'לועדה',right:'לוועדה',source:'learned',fixed:3,kept:0}];
test('classifies kept, reverted, modified and added',()=>{
  const rows=buildChanges({raw,baseline,final,rules});
  const by=Object.fromEntries(rows.map(r=>[r.from+'>'+r.to,r]));
  assert.equal(by['אה>'].status,'kept');assert.equal(by['אה>'].reason.id,'filler');
  assert.equal(by['שבעה>7'].status,'reverted');assert.equal(by['שבעה>7'].reason.id,'number');
  assert.equal(by['לועדה>לוועדה'].status,'kept');assert.equal(by['לועדה>לוועדה'].reason.id,'learnedAuto');
  assert.equal(by['כן>כן,'].status,'reverted');assert.equal(by['כן>כן,'].reason.id,'punct');
  assert.ok(rows.some(r=>r.status==='added'));
  const d=diagnoseFixes(rows);assert.equal(d.reverted,2);assert.ok(diagnosisText(d).includes('פיסוק'));
  const csv=toCsv(rows,{onlyDiff:true,ctx:2,maxChars:20});assert.ok(csv.startsWith('\ufeff'));assert.ok(!csv.includes('אה'));
});
import {runPipeline} from '../lib/engine.js';
test('stutter fragments are dropped only when optStutterKeep is off',()=>{
  const go=(t,o)=>runPipeline(t,{opts:o||{}}).lines.map(l=>l.content).join(' ');
  assert.equal(go('מ-מ-מזהירות'),'מ-, מ-, מזהירות.');
  assert.equal(go('מ-מ-מזהירות',{optStutterKeep:false}),'מזהירות.');
  assert.equal(go('ל-לפתור',{optStutterKeep:false}),'לפתור.');
  assert.equal(go('ה ה המשפט',{optStutterKeep:false}),'המשפט.');
});

test('hundred plus teen is one number',()=>{
  const go=t=>runPipeline(t,{opts:{}}).lines.map(l=>l.content).join(' ').replace(/[\u2066\u2069]/g,'');
  assert.equal(go('מאה תשע עשרה'),'119.');assert.equal(go('אלף תשע מאות תשע עשרה'),'1919.');assert.equal(go('מאה עשרים ושלוש'),'123.');
});
import {weakRules} from '../lib/fixExport.js';
test('weakRules lists only learned rules that were undone, never manual or always',()=>{
  const rules=[{id:1,wrong:'לועדה',right:'לוועדה',source:'learned',fixed:3,kept:0},{id:2,wrong:'בואנה',right:'בוא הנה',source:'manual'},{id:3,wrong:'אבג',right:'אבגד',source:'learned',mode:'always'}];
  const mk=(id,status)=>({status,reason:{id:'learnedAuto',ruleId:id,rule:'x'}});
  const w=weakRules([mk(1,'reverted'),mk(1,'kept'),mk(2,'reverted'),mk(3,'reverted')],rules);
  assert.deepEqual(w.map(x=>[x.id,x.wrong,x.kept]),[[1,1,1]]);
});
import {spellLike,learnFromPair} from '../lib/learn.js';
import {noiseRules} from '../lib/ruleCleanup.js';
test('only spelling-like fixes are learned, rewording is not',()=>{
  assert.ok(spellLike('מועץ עיר','מועצת עיר'));assert.ok(spellLike('בית ספר','ביתספר'));
  assert.ok(!spellLike('הבעיה','הסוגיה'));assert.ok(!spellLike('אני חושב','לדעתי'));
  const c=learnFromPair('הבעיה הייתה במועץ עיר','הסוגיה הייתה במועצת עיר').candidates.map(x=>x.wrong+'>'+x.right);
  assert.ok(!c.some(x=>x.startsWith('הבעיה')));
});
test('noiseRules keeps manual, always, spelling and proven rules',()=>{
  const R=[{id:1,wrong:'הבעיה',right:'הסוגיה',source:'learned',fixed:1},{id:2,wrong:'מועץ',right:'מועצת',source:'learned',fixed:1},
    {id:3,wrong:'בואנה',right:'בוא הנה',source:'manual'},{id:4,wrong:'אחד',right:'שני',source:'learned',mode:'always',fixed:1},
    {id:5,wrong:'אחד',right:'אחרון',source:'learned',fixed:5},{id:6,wrong:'זה',right:'הוא',source:'context',fixed:1}];
  assert.deepEqual(noiseRules(R).map(r=>r.id),[1]);
});
import {ruleAction,bumpJobs,withJobs} from '../lib/learn.js';
test('auto-fix needs two different jobs; untracked rules count as one job',()=>{
  const r={wrong:'עידו',right:'עדו',source:'edit',mode:'learn',fixed:9,kept:0};
  const k='עידו\u0001עדו';
  const th=s=>withJobs({autoConf:.75,autoMin:2,flagConf:.25},s);
  assert.equal(ruleAction(r,{autoConf:.75,autoMin:2,flagConf:.25}),'auto');   // בלי ספירה (קוראים ישנים): כמו קודם
  assert.equal(ruleAction(r,th({})),'auto');   // כלל קיים בלי רשומה: כמו אתמול
  assert.equal(ruleAction(r,th({ruleJobs:{[k]:[1,'a']}})),'flag');   // כלל חדש אחרי עבודה אחת
  assert.equal(ruleAction(r,th({ruleJobs:{[k]:[2,'b']}})),'auto');
  assert.equal(ruleAction({...r,mode:'always'},th({})),'auto');
  assert.equal(ruleAction({...r,source:'manual'},th({})),'manual');
  let j=bumpJobs({},[k],new Set([k]),'עבודה א',new Set([k]));assert.equal(j[k],undefined);   // כלל קיים לא נספר
  const n='חדש\u0001כלל';
  j=bumpJobs({},[n],new Set(),'א',new Set());assert.deepEqual(j[n],[1,'א']);
  j=bumpJobs(j,[n],new Set(),'א',new Set([n]));assert.deepEqual(j[n],[1,'א']);   // אותה עבודה פעם נוספת
  j=bumpJobs(j,[n],new Set([n]),'ב',new Set([n]));assert.deepEqual(j[n],[2,'ב']);
});
import {generalAction,hasTaughtContext} from '../lib/learn.js';
test('taught contexts are protected from cleanup, diagnosis and the general rule',()=>{
  const taught={id:7,wrong:'באר',right:'בר',source:'edit',mode:'learn',fixed:5,kept:0,contexts:{'a:אילן':{fixed:0,kept:0,mode:'always'}}};
  const th={autoConf:.75,autoMin:2,flagConf:.25};
  assert.ok(hasTaughtContext(taught));
  assert.deepEqual(noiseRules([taught,{...taught,id:8,fixed:1,contexts:{},wrong:'שולחן',right:'כיסא'}]).map(r=>r.id),[8]);
  const rows=[{status:'reverted',reason:{id:'learnedAuto',ruleId:7,rule:'x'}}];
  assert.equal(weakRules(rows,[taught]).length,0);
});
test('sound-alike, spacing, acronym and transliteration fixes are learned; rewording is skipped and reported',()=>{
  for(const [a,b] of [['תיאורה','טיוטה'],['תלית','טלית'],['ש אתה','שאתה'],['שח','ש"ח'],['וואטסאפ','WhatsApp'],['החפ"י','הח.פ'],['מועץ עיר','מועצת עיר']])assert.ok(spellLike(a,b),a+' '+b);
  for(const [a,b] of [['אני','אתה'],['הבעיה','הסוגיה'],['כאילו','כי']])assert.ok(!spellLike(a,b),a+' '+b);
  const L=learnFromPair('הבעיה הייתה במועץ עיר','הסוגיה הייתה במועצת עיר');
  assert.ok(L.skipped.some(x=>x.startsWith('הבעיה')));
});
test('auto-recorded contexts with 2 fixes do not protect a rewording rule from noise cleanup',()=>{
  const bad={id:1,wrong:'איזה',right:'העז זה',source:'edit',mode:'learn',fixed:2,kept:5,contexts:{'a:יחסי אנוש':{kept:0,fixed:2}}};
  const taught={id:2,wrong:'הגירה',right:'אגירה זה',source:'edit',mode:'learn',fixed:1,contexts:{'b:מתקן':{mode:'always',fixed:0,kept:0}}};
  const ids=noiseRules([bad,taught]).map(r=>r.id);
  assert.deepEqual(ids,[1]);
});
