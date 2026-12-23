// כללים שנכתבים במילים. הרצה: npm test
import test from 'node:test';
import assert from 'node:assert';
import {parseRule,describeRule} from '../lib/textRules.js';
import {autoPunct} from '../lib/punct.js';

test('ניתוח משפטים',()=>{
  assert.deepStrictEqual(parseRule('אחרי כלומר יבוא פסיק').rule,{kind:'after',words:['כלומר'],sign:','});
  assert.deepStrictEqual(parseRule('לפני אבל פסיק').rule,{kind:'before',words:['אבל'],sign:','});
  assert.deepStrictEqual(parseRule('תמיד פסיקים לפני ואחרי לדעתי').rule,{kind:'around',words:['לדעתי'],sign:','});
  assert.deepStrictEqual(parseRule('המילה וואטסאפ תיכתב כך: WhatsApp').rule,{kind:'spell',wrong:'וואטסאפ',right:'WhatsApp'});
  assert.ok(parseRule('המילה אכן תיכתב כך').error);
  assert.ok(parseRule('בלה בלה').error);
  assert.strictEqual(describeRule(parseRule('אחרי "כלומר" יבוא פסיק').rule),'אחרי "כלומר" יבוא פסיק');
});
test('החלה: מוסיף רק כשאין סימן, ולא בסוף שורה',()=>{
  const r=[parseRule('אחרי כלומר פסיק').rule,parseRule('תמיד פסיקים לפני ואחרי לדעתי').rule];
  assert.strictEqual(autoPunct('זה כלומר טוב מאוד',null,r),'זה כלומר, טוב מאוד');
  assert.strictEqual(autoPunct('אני לדעתי צודק',null,r),'אני, לדעתי, צודק');
  assert.strictEqual(autoPunct('זה כלומר.',null,r),'זה כלומר.');
  assert.strictEqual(autoPunct('זה כלומר. עוד',null,r),'זה כלומר. עוד');
});
