import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoster,mergeRoster,clientOf,roleOfEntry} from '../lib/roster.js';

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

import {typeFieldOf,varsWithType,parseTypes} from '../lib/meetingTypes.js';
test('meeting type goes into the template field when there is one',()=>{
  const fields=[{name:'מספר ישיבה'},{name:'סוג ישיבה'}];
  assert.equal(typeFieldOf(fields),'סוג ישיבה');
  assert.deepEqual(varsWithType({a:'1'},fields,'ישיבת דירקטוריון'),{a:'1','סוג ישיבה':'ישיבת דירקטוריון'});
  assert.deepEqual(varsWithType({a:'1'},[{name:'x'}],'ועדה'),{a:'1'});
  assert.deepEqual(parseTypes('ועדת כספים\nדירקטוריון, ועדת כספים'),['ועדת כספים','דירקטוריון']);
});
test('roster never selects anyone by itself',()=>{
  assert.equal(parseRoster('מר א ב- יו"ר',true).length,1);
});
