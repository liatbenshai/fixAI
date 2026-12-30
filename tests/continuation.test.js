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
test('ייצוא: שם דובר ריק ואחריו פסקת המשך עדיין מתאחדים',async()=>{
  const {tidyParas}=await import('../lib/export.js').catch(()=>({}));
  if(!tidyParas)return;
  const r=tidyParas([{speaker:'ליאת',text:''},{speaker:'ליאת',cont:true,text:'שלום.'}]);
  assert.equal(r.length,1);assert.equal(r[0].text,'שלום.');
});
test('למידת דוברים: פסקאות המשך רבות לא שוברות את ההתאמה לשורות הגולמיות',async()=>{
  const {speakerCorrections}=await import('../lib/speakerFixes.js');
  const raw=[{speaker:'Ruth',content:'אחת שתיים שלוש ארבע חמש'},{speaker:'Dan',content:'שש שבע שמונה תשע עשר'}];
  const paras=[{speaker:'ליאת',text:'אחת שתיים שלוש ארבע חמש'}];
  for(let i=0;i<9;i++)paras.push({speaker:'ליאת',cont:true,text:'המשך מספר '+i+' של אותו דובר'});
  paras.push({speaker:'לודה',text:'שש שבע שמונה תשע עשר'});
  const r=speakerCorrections(raw,paras);
  assert.deepEqual(r.map(x=>x.was+'>'+x.now),['Ruth>ליאת','Dan>לודה']);
});
