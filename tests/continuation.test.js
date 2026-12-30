import test from 'node:test';
import assert from 'node:assert/strict';
import {inheritSpeakers} from '../lib/inheritSpeakers.js';
test('פסקת המשך יורשת את הדובר שלפניה',()=>{
  const r=inheritSpeakers([{speaker:'ליאת',text:'א.'},{speaker:null,text:'ב.'},{speaker:'לודה',text:'ג.'},{speaker:null,text:'ד.'}]);
  assert.deepEqual(r.map(p=>p.speaker),['ליאת','ליאת','לודה','לודה']);
  assert.equal(r[1].cont,true);
});
test('כותרת, הערה ופסקה לפני הדובר הראשון לא יורשות',()=>{
  const r=inheritSpeakers([{speaker:null,text:'פתיחה.'},{speaker:'ליאת',text:'א.'},{speaker:null,text:'(צוחקים)',tag:true},{speaker:null,text:'סעיף 1',h:1},{speaker:null,text:'ב.'}]);
  assert.deepEqual(r.map(p=>p.speaker),[null,'ליאת',null,null,'ליאת']);
});
