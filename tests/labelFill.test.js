import test from 'node:test';
import assert from 'node:assert/strict';
import {fillByLabel} from '../lib/labelFill.js';
const L=s=>s.map(speaker=>({speaker}));
test('fills no-evidence paragraphs by a proven label, yellow',()=>{
  const lines=L(['S1','S1','S1','S2','S2']);
  const res=[{p:0,sure:true},null,{p:0,sure:true},{p:1,sure:true},{p:-1,sure:false}];
  const r=fillByLabel(lines,res);
  assert.equal(res[1].p,0);assert.equal(res[1].sure,false);
  assert.equal(res[4].p,-1);          // S2 has only one proof
  assert.equal(r.filled,1);
});
test('a label shared by two people is not filled',()=>{
  const lines=L(['S1','S1','S1','S1']);
  const res=[{p:0,sure:true},{p:1,sure:true},{p:0,sure:true},null];
  fillByLabel(lines,res);assert.equal(res[3],null);
});
