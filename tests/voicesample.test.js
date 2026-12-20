import test from 'node:test';
import assert from 'node:assert/strict';
import {pickSamples,windowOf,pinFromTime,whyNone} from '../lib/voiceSample.js';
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
test('דובר כללי (Speaker 1) מקבל דגימה בדרגה הנמוכה, ידנית עולה',()=>{
  const s=pickSamples([L('Speaker 1',0)],20);assert.equal(s['Speaker 1'].q,0);
});
test('פסקה קצרה מקבלת דגימה בדרגה נמוכה, ופסקה ארוכה עדיפה',()=>{
  const lines=[L('א',0,'כן.'),L('ב',2),L('א',3,'כן.'),L('ב',20,'כן.'),L('א',30)];
  const s=pickSamples(lines,40);
  assert.ok(s['א']);assert.equal(s['א'].q,2);
  assert.equal(whyNone([L('ג',0,null,{chk:'x'})],'ג').includes('לבדיקה'),true);
});
test('פסקה מסומנת לבדיקה או בלי זמן: אין דגימה, וההסבר נכון',()=>{
  assert.equal(pickSamples([L('ג',0,null,{chk:'x'}),L('ד',9)],20)['ג'],undefined);
  assert.ok(whyNone([L('ג',null)],'ג').includes('אין זמן'));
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
test('פסקה מאומתת עדיפה על פסקה רגילה',()=>{
  const lines=[L('א',0),L('ב',9),L('א',20,null,{ver:true}),L('ב',30)];
  assert.equal(pickSamples(lines,40)['א'].t,20);
});
import {pinFromLine} from '../lib/voiceSample.js';
test('דגימה שליאת קבעה לא נמחקת: ממקום ההשמעה נשארת, מפסקה נבדקת רק הפסקה עצמה',()=>{
  const lines=[L('א',0),L('ב',4),L('א',20)];
  assert.equal(sampleStillValid(lines,'א',pinFromTime(2,30)),true);
  const pl=pinFromLine(lines,0,30);   // חלון של 4 שניות, נוגע רק בפסקה 0
  assert.equal(sampleStillValid([L('א',0),L('ב',9)],'א',{t:0,e:6,pin:true,k:'p'}),true);
  assert.equal(sampleStillValid([L('ב',0),L('ב',9)],'א',{t:0,e:6,pin:true,k:'p'}),false);
});
