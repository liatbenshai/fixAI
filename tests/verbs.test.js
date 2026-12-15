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

// כל הפעלים בגוף ראשון עתיד: מילון (כאן מילון קטן במקום האמיתי) מאשר את הצורה המוצעת
const DICT=new Set(['אהיה','אעביר','אלך','אשמע','ארצה','אעלה','אומר','אתקן','אפגוש','אספר','נפגוש','אוכל','אכול','אשב','אודע','אברר']);
const isWord=w=>DICT.has(w);
const fixG=s=>{let o=s;findAgreement(s,[],{isWord}).reverse().forEach(x=>{o=o.slice(0,x.index)+x.to+o.slice(x.index+x.length);});return o;};
test('her examples, table and generic',()=>{
  ['אהיה','אעביר','אלך','אשמע','ארצה','אעלה','אומר','אתקן'].forEach(f=>{
    const wrong=f==='אומר'?'יאמר':'י'+f.slice(1);
    assert.strictEqual(fix('אני '+wrong+' מחר'),'אני '+f+' מחר',f);
  });
});
test('generic verbs outside the table',()=>{
  assert.strictEqual(fixG('אני לא יפגוש אותו'),'אני לא אפגוש אותו');
  assert.strictEqual(fixG('אני תספר לך'),'אני אספר לך');
  assert.strictEqual(fixG('אנחנו יפגוש אותם'),'אנחנו נפגוש אותם');
  assert.strictEqual(fixG('אני יאכל'),'אני אוכל');                // פ"א: אוכל ולא אאכל
  assert.strictEqual(fixG('אני יעבירו'),'אני אעביר');            // צורת רבים בטבלה
});
test('generic does not touch present, nouns, adjectives or plural',()=>{
  ['אני יכול לבוא','אני יודע','אני יושב כאן','אני תמיד כאן','אני יפה','אני תספרי'].forEach(s=>assert.strictEqual(fixG(s),s));
});
test('generic needs a dictionary',()=>assert.strictEqual(fix('אני יפגוש'),'אני יפגוש'));
