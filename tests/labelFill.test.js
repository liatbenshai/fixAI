import test from 'node:test';
import assert from 'node:assert/strict';
import {fillByLabel} from '../lib/labelFill.js';
const LONG='מילה '.repeat(14).trim();
const L=s=>s.map(speaker=>({speaker,content:LONG}));
test('fills no-evidence paragraphs by a proven label, yellow',()=>{
  const lines=L(['S1','S1','S1','S1','S1','S1','S2','S2']);
  const res=[{p:0,sure:true},null,{p:0,sure:true},{p:0,sure:true},{p:0,sure:true},{p:0,sure:true},{p:1,sure:true},{p:-1,sure:false}];
  const r=fillByLabel(lines,res);
  assert.equal(res[1].p,0);assert.equal(res[1].sure,false);
  assert.equal(res[7].p,-1);          // S2 has only one proof
  assert.equal(r.filled,1);
});
test('a label shared by two people is not filled',()=>{
  const lines=L(['S1','S1','S1','S1']);
  const res=[{p:0,sure:true},{p:1,sure:true},{p:0,sure:true},null];
  fillByLabel(lines,res);assert.equal(res[3],null);
});

test('short paragraphs are not filled by label',()=>{
  const lines=[{speaker:'S1',content:LONG},{speaker:'S1',content:LONG},{speaker:'S1',content:'נכון נכון'}];
  const res=[{p:0,sure:true},{p:0,sure:true},null];
  fillByLabel(lines,res);assert.equal(res[2],null);
});
