import test from 'node:test';
import assert from 'node:assert/strict';
import {measureAccuracy} from '../lib/speakerAccuracy.js';
test('דיוק לפי אורך ולפי חילוף דוברים',()=>{
  const base='דנה:\tמה שלומך היום בעבודה\nדנה:\tבסדר גמור\nרוני:\tאני חושבת שצריך להמשיך עם התוכנית הזאת כבר מחר בבוקר עם כולם';
  const fin='דנה:\tמה שלומך היום בעבודה\nרוני:\tבסדר גמור\nרוני:\tאני חושבת שצריך להמשיך עם התוכנית הזאת כבר מחר בבוקר עם כולם';
  const r=measureAccuracy([{baseline:base,final:fin}]);
  assert.equal(r.total,3);assert.equal(r.ok,2);
  assert.deepEqual(r.byLen.s,{n:1,ok:0});
  assert.deepEqual(r.turn,{n:1,ok:0});
  assert.deepEqual(r.pairs,[{was:'דנה',now:'רוני',n:1}]);
});
