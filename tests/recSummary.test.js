import test from 'node:test';
import assert from 'node:assert/strict';
import {assignKnown} from '../lib/speakers.js';
import {recSummary,lastTextTime} from '../lib/recSummary.js';

const raw=`Speaker 1: (0:01) : שלום לכולם, אני חושבת שנתחיל.
Speaker 2: (0:05) : אני חושבת שכן.
Speaker 1: (0:09) : מעיין, מה דעתך על ההצעה?
Speaker 2: (0:12) : אני בעד. אני חושבת שזה טוב.
Speaker 1: (0:20) : תודה, מעיין. ורויטל תוסיף בהמשך.
Speaker 3: (1:25) : אפשר לשאול משהו?`;
const people=[{name:'מעיין',gender:'f'},{name:'רויטל',gender:'f'},{name:'דנה',gender:'f'}];
const rows=assignKnown(raw,people);

test('last time in text',()=>assert.equal(lastTextTime(raw),85));
test('heard, mentioned and missing are told apart',()=>{
  const s=recSummary({raw,rows,names:people});
  assert.deepEqual(s.heard.map(x=>x.name),['מעיין']);
  assert.deepEqual(s.mentioned.map(x=>x.name),['רויטל']);
  assert.deepEqual(s.missing.map(x=>x.name),['דנה']);
  assert.equal(s.speakers,3);
});
test('length mismatch is flagged',()=>{
  assert.ok(recSummary({raw,rows,names:people,duration:600}).flags.some(f=>/לא תומלל/.test(f)));
  assert.ok(recSummary({raw,rows,names:people,duration:30}).flags.some(f=>/הקובץ הנכון/.test(f)));
  assert.ok(!recSummary({raw,rows,names:people,duration:88}).flags.some(f=>/אורך/.test(f)));
});
test('previous client speakers absent -> flag',()=>{
  const s=recSummary({raw,rows:assignKnown(raw,[]),names:[],prevNames:['יוסי']});
  assert.ok(s.flags.some(f=>/הלקוח/.test(f)));
});

test('unnamed speaker gets a fixable issue with a 10s sample window',()=>{
  const s=recSummary({raw,rows,names:people,duration:90});
  const u=s.issues.find(i=>i.kind==='unnamed');
  assert.ok(u&&u.solvable);
  assert.ok(u.sample&&u.sample.e-u.sample.t<=10&&u.sample.e>u.sample.t);
});
test('missing listed name is a fixable "absent" issue, gone once marked absent',()=>{
  assert.ok(recSummary({raw,rows,names:people}).issues.some(i=>i.kind==='absent'&&i.name==='דנה'));
  const s=recSummary({raw,rows,names:people,absent:['דנה']});
  assert.ok(!s.issues.some(i=>i.kind==='absent'));
  assert.deepEqual(s.absentMarked.map(x=>x.name),['דנה']);
});
test('duration mismatch is a decision, not fixable',()=>{
  const s=recSummary({raw,rows,names:people,duration:600});
  assert.ok(s.decisions.some(i=>/לא תומלל/.test(i.text)));
  assert.ok(!s.fixable.some(i=>/לא תומלל/.test(i.text)));
});
test('suggests the folder whose list matches the speakers',()=>{
  const folders=[{id:'a',name:'א',client:[{name:'יוסי'},{name:'דנית'}]},{id:'b',name:'ב',client:[{name:'מעיין'},{name:'רויטל'}]}];
  const s=recSummary({raw,rows:assignKnown(raw,[]),names:[{name:'יוסי'}],folders,folderId:'a'});
  const f=s.issues.find(i=>i.kind==='folder');
  assert.ok(f&&f.folder==='b');
  assert.ok(!recSummary({raw,rows,names:people,folders,folderId:'b'}).issues.some(i=>i.kind==='folder'));
});
