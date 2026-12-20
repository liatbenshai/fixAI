import test from 'node:test';
import assert from 'node:assert/strict';
import {pickSamples,windowOf,pinFromTime} from '../lib/voiceSample.js';
const L=(speaker,t,text,x={})=>({speaker,t,text:text||'זה משפט ארוך מספיק כדי לשמש כדגימה של הדובר',...x});
test('דגימה מפסקה בטוחה, ידנית עדיפה',()=>{
  const lines=[L('שלומי',0),L('משה',7),L('שלומי',14,null,{man:true}),L('משה',21)];
  const s=pickSamples(lines,30);
  assert.equal(s['שלומי'].t,14);assert.equal(s['שלומי'].m,true);
  assert.ok(s['משה'].e-s['משה'].t<=8);
});
test('פסקה מסומנת לבדיקה לא משמשת, ואין דגימה בלי ראיה',()=>{
  const lines=[L('שלומי',0,null,{chk:'לא בטוח'}),L('משה',9)];
  const s=pickSamples(lines,20);
  assert.equal(s['שלומי'],undefined);assert.ok(s['משה']);
});
test('דובר כללי (Speaker 1) לא נבחר אוטומטית',()=>{
  assert.deepEqual(pickSamples([L('Speaker 1',0)],20),{});
});
test('פסקה קצרה מדי בזמן או במילים נדחית',()=>{
  const lines=[L('א',0,null),L('ב',2,null),L('א',3,'כן.')];
  assert.equal(windowOf(lines,0,20),null);
  assert.deepEqual(pickSamples(lines,6),{});
});
test('דגימה שהוצמדה לא נדרסת',()=>{
  const lines=[L('א',0),L('ב',9)];
  const s=pickSamples(lines,20,{'א':{t:50,e:55,pin:true,m:true}});
  assert.equal(s['א'].t,50);
});
test('הצמדה לפי מקום ההשמעה',()=>{
  const p=pinFromTime(100,103);assert.equal(p.e,103);assert.equal(p.pin,true);
});
import {sampleStillValid} from '../lib/voiceSample.js';
test('דגימה שהפסקה שלה עברה לדובר אחר כבר לא תקפה',()=>{
  const lines=[L('א',0),L('ב',9),L('א',20)];
  assert.equal(sampleStillValid(lines,'א',{t:0,e:6}),true);
  lines[0].speaker='ב';
  assert.equal(sampleStillValid(lines,'א',{t:0,e:6}),false);
});
test('קטע שחורג לפסקה של דובר אחר לא תקף, וגם פסקה מסומנת לבדיקה',()=>{
  const lines=[L('א',0),L('ב',4),L('א',20)];
  assert.equal(sampleStillValid(lines,'א',{t:0,e:6}),false);
  assert.equal(sampleStillValid([L('א',0,null,{chk:'x'}),L('ב',9)],'א',{t:0,e:6}),false);
});
