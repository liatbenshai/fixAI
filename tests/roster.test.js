import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoster,mergeRoster,clientOf,rememberSpeakers,roleOfEntry} from '../lib/roster.js';

const txt='מר אלי דוקורסקי- ראש העיר\nגב\' ענת וורמברנד- המשנה לראש העיר\nעו"ד מימון פאר- חבר מועצה';
test('paste: name, role and gender from title',()=>{
  const r=parseRoster(txt,true);
  assert.equal(r.length,3);
  assert.equal(r[0].name,'אלי דוקורסקי');assert.equal(r[0].gender,'m');assert.equal(r[0].perm,true);
  assert.equal(r[1].gender,'f');assert.equal(roleOfEntry(r[1]),'המשנה לראש העיר');
});
test('merge keeps existing and adds only new names',()=>{
  const a=parseRoster(txt,true);
  const m=mergeRoster(a,parseRoster('מר אלי דוקורסקי- ראש העיר\nמר דוד חדש- גזבר',false));
  assert.equal(m.length,4);assert.equal(m[0].perm,true);assert.equal(m[3].perm,false);
});
test('clientOf: meeting keeps full name, plain talk gets role',()=>{
  const e=parseRoster(txt,true)[0];
  assert.equal(clientOf(e,true).full,'מר אלי דוקורסקי, ראש העיר');
  assert.equal(clientOf(e,false).role,'ראש העיר');
});
test('speakers typed in a job are remembered as casual, once',()=>{
  const r=parseRoster(txt,true);
  const n=rememberSpeakers(r,[{name:'אלי דוקורסקי'},{name:'דנה'}],false);
  assert.equal(n.length,4);assert.equal(n[3].perm,false);
  assert.equal(rememberSpeakers(n,[{name:'דנה'}],false),null);
});
