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
