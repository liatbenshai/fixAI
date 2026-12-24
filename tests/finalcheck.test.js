import test from 'node:test';
import assert from 'node:assert/strict';
import {reasonsOf,sortItems,windowOf,summaryText,MAX_PLAY} from '../lib/finalCheck.js';

test('סיבות הסימון',()=>{
  assert.deepEqual(reasonsOf({}),[]);
  assert.deepEqual(reasonsOf({unsure:true,chk:'נראה שמדברים כאן שניים',words:['בית','בית',' ']}).map(r=>r.kind),['unsure','chk','word']);
  assert.equal(reasonsOf({words:['שלום','עולם']})[0].label,'מילה חשודה: שלום, עולם');
  assert.equal(reasonsOf({chk:' '})[0].label,'לבדיקה');
});
test('מיון לפי זמן, יציב',()=>{
  const r=sortItems([{t:30,n:'c'},{t:10,n:'a'},{t:30,n:'d'},{t:20,n:'b'}]);
  assert.deepEqual(r.map(x=>x.n),['a','b','c','d']);
});
test('חלון השמעה: כמה שניות לפני, עד הפסקה הבאה',()=>{
  assert.deepEqual(windowOf({t:100,end:112},5),{start:95,stop:112});
  assert.deepEqual(windowOf({t:2,end:9},5),{start:0,stop:9});
  assert.deepEqual(windowOf({t:2,end:9},5,1),{start:1,stop:9});
  const w=windowOf({t:100,end:900},5);assert.equal(w.stop,100+MAX_PLAY);
  assert.equal(windowOf({t:50,end:null},5).stop,60);
});
test('סיכום',()=>{
  assert.match(summaryText({ok:3,fixed:1,skipped:2,total:6}),/3 אושרו, 1 תוקנו, 2 נדלגו.*נשארו מסומנות/);
  assert.equal(summaryText({ok:0,fixed:0,skipped:0,total:0}),'אין סימונים לבדיקה.');
});
