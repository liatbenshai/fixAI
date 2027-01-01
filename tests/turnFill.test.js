import test from 'node:test';
import assert from 'node:assert/strict';
import {turnFill} from '../lib/turnFill.js';
const W=(n)=>n;
test('dialogue: short between two long of same person, strict alternation',()=>{
  const ps=[0,1,0,-1,0,1,0];const words=[20,2,20,2,20,2,20];
  const r=turnFill(ps,words,[]);assert.deepEqual(r.map(x=>[x.i,x.p,x.rule]),[[3,1,'dialog']]);
});
test('dialogue: a third person in the window blocks it',()=>{
  const ps=[0,1,0,-1,0,2,0];assert.equal(turnFill(ps,[20,2,20,2,20,2,20],[]).length,0);
});
test('dialogue: long unassigned is not filled',()=>{
  const ps=[0,1,0,-1,0,1,0];assert.equal(turnFill(ps,[20,2,20,30,20,2,20],[]).length,0);
});
test('handover: next paragraph is the other of two people',()=>{
  const ps=[0,1,0,-1,1,0];const words=[30,30,3,40,30,30];
  const texts=['','','בבקשה גברת כהן','','',''];
  const r=turnFill(ps,words,texts);assert.equal(r[0].rule,'handover');assert.equal(r[0].p,1);assert.equal(r[0].i,3);
});
test('handover without the phrase does nothing',()=>{
  assert.equal(turnFill([0,1,0,-1,1,0],[30,30,3,40,30,30],['','','כן בסדר','','','']).length,0);
});
