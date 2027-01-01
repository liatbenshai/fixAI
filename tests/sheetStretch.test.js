import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetStretches} from '../lib/recorderSheet.js';
const sheet={rows:[{name:'א',words:'אחד שניים שלושה'},{name:'ב',words:'כן'},{name:'א',words:'תודה רבה'},{name:'ג',words:'שלום לכולם היום'}]};
test('rows between two anchors become a stretch',()=>{
  const r=sheetStretches([{i:3,row:0},{i:9,row:3}],sheet);
  assert.equal(r.length,1);assert.deepEqual(r[0].turns.map(t=>t.name),['ב','א']);assert.equal(r[0].from,3);assert.equal(r[0].to,9);
});
test('adjacent rows give nothing',()=>{assert.equal(sheetStretches([{i:3,row:0},{i:5,row:1}],sheet).length,0);});
test('rows before the first and after the last anchor are included with virtual borders',()=>{
  const r=sheetStretches([{i:5,row:1}],sheet,40,20);
  assert.equal(r.length,2);assert.deepEqual(r[0].turns.map(t=>t.name),['א']);assert.equal(r[0].from,0);assert.deepEqual(r[1].turns.map(t=>t.name),['א','ג']);assert.equal(r[1].to,20);
});
