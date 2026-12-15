import test from 'node:test';
import assert from 'node:assert';
import {findAgreement,personPair,agree} from '../lib/verbs.js';
const fix=s=>{let o=s;findAgreement(s).reverse().forEach(x=>{o=o.slice(0,x.index)+x.to+o.slice(x.index+x.length);});return o;};

test('אני לא יהיה -> אהיה',()=>assert.strictEqual(fix('אני לא יהיה זמינה מחר'),'אני לא אהיה זמינה מחר'));
test('כל הגופים של להיות',()=>{
  assert.strictEqual(fix('אנחנו יהיה שם'),'אנחנו נהיה שם');
  assert.strictEqual(fix('אתה יהיה שם'),'אתה תהיה שם');
  assert.strictEqual(fix('את יהיה שם'),'את תהיי שם');
  assert.strictEqual(fix('אתם יהיה שם'),'אתם תהיו שם');
  assert.strictEqual(fix('הם תהיה שם'),'הם יהיו שם');
  assert.strictEqual(fix('היא יהיה שם'),'היא תהיה שם');
});
test('prefixes on the pronoun and two adverbs',()=>{
  assert.strictEqual(fix('כשאני כבר לא תבוא'),'כשאני כבר לא אבוא');
  assert.strictEqual(fix('ושאנחנו גם לא ילך'),'ושאנחנו גם לא נלך');
});
test('correct text is untouched',()=>{
  ['אני אהיה שם','הוא יהיה שם','הם יהיו שם','אני לא אקבל','הוא נהיה עצבני','זה נעשה בחשאי','הוא נעשה'].forEach(s=>assert.strictEqual(fix(s),s));
});
test('only when pronoun is adjacent',()=>{
  assert.strictEqual(fix('אני יודע מה יהיה'),'אני יודע מה יהיה');
  assert.strictEqual(fix('אני, יהיה שם'),'אני, יהיה שם');
  assert.strictEqual(fix('מאני יהיה'),'מאני יהיה');
});
test('personPair detects a taught person fix',()=>{
  assert.deepStrictEqual(personPair('יהיה','אהיה'),{verb:'להיות',from:'y',to:'a'});
  assert.strictEqual(personPair('יהיה','בסדר'),null);
  assert.strictEqual(agree('ילך','n'),'נלך');
});
