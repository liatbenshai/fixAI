import test from 'node:test';
import assert from 'node:assert/strict';
import {assignKnown} from '../lib/speakers.js';

const raw=`Speaker 1: (0:01) : שלום לכולם, אני חושבת שנתחיל.
Speaker 2: (0:05) : אני חושבת שכן.
Speaker 1: (0:09) : מעיין, מה דעתך על ההצעה?
Speaker 2: (0:12) : אני בעד. אני חושבת שזה טוב.
Speaker 1: (0:20) : תודה, מעיין.
Speaker 3: (0:25) : אפשר לשאול משהו?
Speaker 1: (0:30) : בטח.`;
const people=[{name:'מעיין',gender:'f'},{name:'רויטל',gender:'f'},{name:'דנה',gender:'f'}];

test('name comes from direct address, with the evidence line',()=>{
  const r=assignKnown(raw,people).find(x=>x.orig==='Speaker 2');
  assert.equal(r.name,'מעיין');
  assert.match(r.why,/פנו אליו בשם/);
});
test('gender alone never assigns a name',()=>{
  const r=assignKnown(raw,people);
  assert.equal(r.find(x=>x.orig==='Speaker 3').name,'');
  assert.equal(r.find(x=>x.orig==='Speaker 3').why,'');
  // כל הדוברות נשים, ועדיין אין שם בלי ראיה
  assert.equal(r.filter(x=>x.name).length<3,true);
});
test('no names given: nothing is predicted',()=>{
  const r=assignKnown(raw,[]);
  r.forEach(x=>assert.equal(x.name,''));
});
