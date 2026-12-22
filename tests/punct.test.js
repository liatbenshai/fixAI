// למידת פיסוק לפי מילה סמוכה. הרצה: npm test
import test from 'node:test';
import assert from 'node:assert';
import {learnPunct,decide,autoPunct,punctItems} from '../lib/punct.js';

test('פסיק לפני נכון? נלמד מהמילה הבאה, בלי קשר למילה שלפניה',()=>{
  let S=learnPunct('זה ככה. נכון?','זה ככה, נכון?',{}).stats;
  assert.ok(S['n:נכון']);
  // מילה קודמת אחת בלבד: עוד לא כלל על "נכון" בכלל
  assert.strictEqual(decide(S,'','בית','נכון','.'),null);
  let d;
  S=learnPunct('הלכנו הביתה. נכון?','הלכנו הביתה, נכון?',S).stats;
  d=decide(S,'','בית','נכון','.');
  assert.strictEqual(d.to,',');assert.strictEqual(d.auto,true);
  assert.strictEqual(autoPunct('הוא בא. נכון?',S),'הוא בא, נכון?');
});
test('נקודה לא נלמדת ממילה אחת בלבד',()=>{
  let S=learnPunct('הלכנו הביתה אחר כך','הלכנו הביתה. אחר כך',{}).stats;
  S=learnPunct('באנו הביתה אחר כך','באנו הביתה. אחר כך',S).stats;
  assert.ok(!S['n:אחר']);assert.ok(!S['u:הביתה']);
  assert.strictEqual(decide(S,'','הוא','אחר',''),null);
});
test('פסיק אחרי כאילו נלמד, ומה שנשאר כמו שהיה עוצר את התיקון האוטומטי',()=>{
  let S={};
  S=learnPunct('אני כאילו הלכתי','אני, כאילו, הלכתי',S).stats;
  S=learnPunct('הוא כאילו בא','הוא, כאילו, בא',S).stats;
  assert.strictEqual(autoPunct('היא כאילו חזרה',S),'היא, כאילו, חזרה');
  // שלוש פעמים נשאר בלי פסיק: היחס יורד והתיקון האוטומטי נעצר
  for(let i=0;i<3;i++)S=learnPunct('אני כאילו הלכתי','אני כאילו הלכתי',S).stats;
  assert.notStrictEqual(autoPunct('היא כאילו חזרה',S),'היא, כאילו, חזרה');
});
test('פריטי "מה נלמד" לפיסוק',()=>{
  const b={};const a=learnPunct('זה ככה. נכון?','זה ככה, נכון?',b).stats;
  const it=punctItems(b,a);
  assert.ok(it.length&&it.every(x=>x.punct&&x.now==='off'&&x.left>=1));
  const a2=learnPunct('הלכנו הביתה. נכון?','הלכנו הביתה, נכון?',a).stats;
  assert.ok(punctItems(a,a2).some(x=>x.now==='auto'&&x.became));
});
test('הקשר צר: שתי תיקונים באותו צירוף לא הופכים לכלל על המילה הבאה',()=>{
  let S={};
  for(let i=0;i<2;i++)S=learnPunct('הוא אמר שלום','הוא אמר, שלום',S).stats;
  assert.strictEqual(decide(S,'','הם','שלום',''),null);
  assert.strictEqual(decide(S,'הוא','אמר','שלום','').auto,true);
});
