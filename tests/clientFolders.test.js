import test from 'node:test';
import assert from 'node:assert/strict';
import {clientNameOfTemplate,folderForNewTemplate,isRegular,missingClientJob} from '../lib/folders.js';
test('שם לקוח מתוך שם תבנית',()=>{
  assert.equal(clientNameOfTemplate('עיריית קריית ביאליק - דף ייצוא'),'עיריית קריית ביאליק');
  assert.equal(clientNameOfTemplate('נקסטקום'),'נקסטקום');
});
test('תבנית חדשה יוצרת תיקיית לקוח, בלי כפילות',()=>{
  const a=folderForNewTemplate([],{id:'t1',name:'פארק אריאל שרון - דף ייצוא'});
  assert.equal(a.folders[0].name,'פארק אריאל שרון');assert.ok(isRegular(a.folders[0]));
  assert.equal(folderForNewTemplate(a.folders,{id:'t1',name:'x'}),null);
  const b=folderForNewTemplate([{id:'f1',name:'נקסטקום'}],{id:'t2',name:'נקסטקום - דף ייצוא'});
  assert.equal(b.folders.length,1);assert.equal(b.folders[0].template,'t2');
});
test('עבודה דורשת לקוח ומספר',()=>{
  assert.ok(missingClientJob('', '12'));assert.ok(missingClientJob('f1',' '));assert.equal(missingClientJob('f1','12'),'');
});
