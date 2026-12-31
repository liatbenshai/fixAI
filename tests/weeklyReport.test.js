import test from 'node:test';
import assert from 'node:assert/strict';
import {countEdits,weeklyReport,weekStart} from '../lib/weeklyReport.js';
import {folderLabel} from '../lib/folders.js';

test('ספירת תיקונים',()=>{
  const c=countEdits('דיברנו על מועץ העיר היום','דיברנו על מועצת העיר היום');
  assert.equal(c.edits,1);assert.equal(c.words,5);assert.equal(c.per1000,200);
  assert.equal(countEdits('אבג','אבג').edits,0);
  assert.equal(countEdits('','x'),null);
});
test('השוואה לשבוע הקודם',()=>{
  const now=new Date('2026-12-30T12:00:00');   // רביעי
  const ws=weekStart(now);
  const day=n=>{const d=new Date(ws);d.setDate(d.getDate()+n);d.setHours(10);return d.toISOString();};
  const jobs=[
    {name:'א',baseline:'אחד שניים שלושה ארבעה',final:'אחד שניים שלושה חמישה',created_at:day(1)},
    {name:'ב',baseline:'אחד שניים שלושה ארבעה',final:'אחד שישה שלושה חמישה',created_at:day(-3)},
    {name:'ישן',baseline:'א ב',final:'ג ד',created_at:day(-20)}];
  const r=weeklyReport(jobs,now);
  assert.equal(r.thisWeek.jobs,1);assert.equal(r.lastWeek.jobs,1);
  assert.equal(r.thisWeek.edits,1);assert.equal(r.lastWeek.edits,2);
  assert.equal(r.change,-50);
});
test('הקשר קבוע נכנס לשם הלקוח',()=>{
  assert.equal(folderLabel({name:'כהן',note:' בית משפט לענייני משפחה '}),'כהן - בית משפט לענייני משפחה');
  assert.equal(folderLabel({name:'כהן'}),'כהן');assert.equal(folderLabel(null),'');
});
