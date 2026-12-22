import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePeople,peopleText,commaStyleOf,isListField} from '../lib/people.js';

test('comma style: name, role (alias), one line per person',()=>{
  const list=[{name:'פרו"פ טל אבגד',role:'שופט',alias:"השופט ט'"},{name:'שלמה אברהם',role:'',alias:'הסטודנט'}];
  const t=peopleText(list,'',true);
  assert.equal(t,'פרו"פ טל אבגד, שופט (השופט ט\')\nשלמה אברהם (הסטודנט)');
  assert.deepEqual(parsePeople(t,true),list.map(p=>({...p})));
});
test('a single comma-style line is one person, not split on the comma',()=>{
  assert.deepEqual(parsePeople('עו"ד טל אבריאל, יועץ משפטי לבית הדין (יועמ"ש ביה"ד)',true),[{name:'עו"ד טל אבריאל',role:'יועץ משפטי לבית הדין',alias:'יועמ"ש ביה"ד'}]);
});
test('dash style (other pages) is unchanged, and an alias is kept at the end',()=>{
  assert.equal(peopleText([{name:'מר אלי',role:'ראש העיר'}],''),'מר אלי- ראש העיר');
  assert.deepEqual(parsePeople('מר אלי- ראש העיר (המנכ"ל)'),[{name:'מר אלי',role:'ראש העיר',alias:'המנכ"ל'}]);
  assert.deepEqual(parsePeople('מר אלי- ראש העיר'),[{name:'מר אלי',role:'ראש העיר'}]);
});
test('comma style is chosen by the page default; dash pages stay dash',()=>{
  assert.equal(commaStyleOf(['עו"ד א, יועץ (יועמ"ש)//גב\' ב, מזכירה (מזכירה)']),true);
  assert.equal(commaStyleOf(['מר א - ראש העיר//גב\' ב - מנכ"לית']),false);
  assert.equal(commaStyleOf([undefined,'']),false);
});
test('the prosecutor and the accused are person lists',()=>{
  assert.ok(isListField('התובע המשמעתי'));assert.ok(isListField('הנקבל'));
});
