import test from 'node:test';
import assert from 'node:assert/strict';
import {similarCandidates} from '../lib/similarFix.js';
test('פסקאות סמוכות של הדובר הקודם ברצף מוצעות, ועוצרים בדובר אחר ובפסקה מאומתת',()=>{
  const L=['א','א','א','ב','א','א','א'].map(s=>({speaker:s}));L[5].ver=true;
  assert.deepEqual(similarCandidates(L,[{k:1,was:'א'}]),[0,2]);
  assert.deepEqual(similarCandidates(L,[{k:4,was:'א'}]),[]);
});
test('פסקה שכבר תוקנה לא מוצעת שוב ולא עוצרת את הרצף',()=>{
  const L=['א','א','א','א'].map(s=>({speaker:s}));
  assert.deepEqual(similarCandidates(L,[{k:0,was:'א'},{k:2,was:'א'}]),[1,3]);
});
