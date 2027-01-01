import test from 'node:test';
import assert from 'node:assert/strict';
import {orderAlign} from '../lib/orderAlign.js';
test('follows the sheet order across label changes, fills unknown paragraphs',()=>{
  // דף: 0,1,2,1 . פסקאות: שלוש מילים בתווית A, ב, ג, ד
  const labels=['A','B','C','C','D'];
  const known=[{p:0,sure:true},null,null,{p:2,sure:true},null];
  const rowsP=[0,1,2,1];
  const r=orderAlign({labels,known,rowsP,anchorAt:{}});
  assert.deepEqual(r.fill.map(x=>[x.i,x.p]),[[1,1],[2,2],[4,1]]);
});
test('anchor pins a paragraph to its row',()=>{
  const labels=['A','A','A'];const known=[null,null,null];const rowsP=[0,1,2];
  const r=orderAlign({labels,known,rowsP,anchorAt:{0:0,2:2}});
  assert.equal(r.row[0],0);assert.equal(r.row[2],2);
});
test('empty input is safe',()=>{assert.deepEqual(orderAlign({labels:[],known:[],rowsP:[],anchorAt:{}}),{row:[],fill:[]});});
