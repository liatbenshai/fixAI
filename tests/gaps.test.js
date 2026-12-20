import test from 'node:test';
import assert from 'node:assert/strict';
import {addMeetingGaps} from '../lib/gaps.js';
const sp=t=>({speaker:'א',text:t}),h=(n,t)=>({h:n,text:t});
const shape=a=>a.map(p=>(p.blank||(!p.speaker&&!p.h&&!String(p.text).trim()))?'_':p.h?'H'+p.h:'s').join('');
test('סעיף: רווח מעל. החלטה: רווח מעל ומתחת',()=>{
  assert.equal(shape(addMeetingGaps([sp('x'),h(1,'1. נושא'),sp('y'),h(2,'החלטה: אושר'),sp('z')])),'s_H1s_H2_s');
});
test('לא מוסיפים בתחילת הגוף ולא בסוף',()=>{
  assert.equal(shape(addMeetingGaps([h(1,'1. נושא'),sp('y'),h(2,'החלטה')])),'H1s_H2');
});
test('החלטה ואחריה סעיף: רווח אחד בלבד',()=>{
  assert.equal(shape(addMeetingGaps([sp('x'),h(2,'החלטה'),h(1,'2. נושא')])),'s_H2_H1');
});
test('שורה ריקה קיימת לא מוכפלת',()=>{
  assert.equal(shape(addMeetingGaps([sp('x'),{text:''},h(1,'1. נושא'),h(2,'החלטה'),{text:' '},sp('y')])),'s_H1_H2_s');
});
test('קריאה כפולה לא מוסיפה רווחים',()=>{
  const once=addMeetingGaps([sp('x'),h(1,'1. נושא'),h(2,'החלטה'),sp('y')]);
  assert.equal(shape(addMeetingGaps(once)),shape(once));
});
test('כותרת משנה ופסקאות רגילות לא מושפעות',()=>{
  assert.equal(shape(addMeetingGaps([sp('x'),h(3,'3.1 משנה'),sp('y')])),'sH3s');
});
