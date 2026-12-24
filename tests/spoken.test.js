// נכון? כאילו וואטסאפ. הרצה: npm test
import test from 'node:test';
import assert from 'node:assert';
import {fixSpoken,fixNachon,fixKaylu,fixWhatsApp} from '../lib/spoken.js';
import {runPipeline,stripAll} from '../lib/engine.js';
const run=raw=>stripAll(runPipeline('Speaker 1: (0:03) : '+raw,{opts:{},params:{},year:'2026',speakerMap:{},genderMap:{},alwaysRules:[],learnFn:null}).lines[0].content);

test('נכון? מקבל פסיק ולא נקודה',()=>{
  assert.strictEqual(fixNachon('זה ככה. נכון?'),'זה ככה, נכון?');
  assert.strictEqual(fixNachon('זה ככה נכון?'),'זה ככה, נכון?');
  assert.strictEqual(fixNachon('נכון?'),'נכון?');
  assert.strictEqual(fixNachon('כן. נכון להיום זה טוב.'),'כן. נכון להיום זה טוב.');
  assert.strictEqual(fixNachon('זה ככה, נכון?'),'זה ככה, נכון?');
});
test('כאילו בין פסיקים',()=>{
  assert.strictEqual(fixKaylu('אני כאילו הלכתי'),'אני, כאילו, הלכתי');
  assert.strictEqual(fixKaylu('אני, כאילו, הלכתי'),'אני, כאילו, הלכתי');
  assert.strictEqual(fixKaylu('כאילו הלכתי'),'כאילו, הלכתי');
  assert.strictEqual(fixKaylu('הלכתי כאילו.'),'הלכתי, כאילו.');
  assert.strictEqual(fixKaylu('וכאילו הלכתי'),'וכאילו הלכתי');
});
test('וואטסאפ באנגלית עם מקף צמוד',()=>{
  assert.strictEqual(fixWhatsApp('שלחתי בוואטסאפ'),'שלחתי ב-WhatsApp');
  assert.strictEqual(fixWhatsApp('הודעת וואטסאפ של הלקוח'),'הודעת WhatsApp של הלקוח');
  assert.strictEqual(fixWhatsApp('וגם מהוואטסאפ'),'וגם מה-WhatsApp');
});
test('המנוע מחיל את הכללים',()=>{
  assert.match(run('שלחתי בוואטסאפ. נכון? אני כאילו הלכתי.'),/ב-WhatsApp, נכון\?.*אני, כאילו, הלכתי/);
});

import {glueLatin} from '../lib/spoken.js';
test('אות יחס לפני מילה לועזית תמיד עם מקף',()=>{
  assert.strictEqual(glueLatin('שלחתי בWhatsApp והPDF, שiPhone'),'שלחתי ב-WhatsApp וה-PDF, ש-iPhone');
  assert.strictEqual(glueLatin('Hello world ב-WhatsApp'),'Hello world ב-WhatsApp');
});
test('כלל קבוע שמחליף וואטסאפ ב-WhatsApp משאיר מקף עם תחילית',()=>{
  const out=stripAll(runPipeline('Speaker 1: (0:03) : שלחתי בוואטסאפ ומהוואטסאפ',{opts:{optSpoken:false},params:{},year:'2026',speakerMap:{},genderMap:{},alwaysRules:[{find:'וואטסאפ',replace:'WhatsApp',word:true}],learnFn:null}).lines[0].content);
  assert.match(out,/ב-WhatsApp ומה-WhatsApp/);
});
