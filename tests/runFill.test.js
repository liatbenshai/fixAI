import test from 'node:test';
import assert from 'node:assert/strict';
import {runFill} from '../lib/runFill.js';
import {fillByLabel} from '../lib/labelFill.js';
test('unassigned paragraph inside a same-label run of one person is filled',()=>{
  const r=runFill(['S1','S1','S1','S2','S2'],[0,-1,0,-1,1]);
  assert.deepEqual(r.fill,[-1,0,-1,1,-1]);
});
test('run with two different people is not filled',()=>{
  const r=runFill(['S1','S1','S1'],[0,-1,1]);assert.deepEqual(r.fill,[-1,-1,-1]);
});
test('single-paragraph run is not filled (nothing to continue)',()=>{
  assert.deepEqual(runFill(['S1'],[-1]).fill,[-1]);
});
test('fillByLabel uses run continuity first, yellow and explained',()=>{
  const lines=[{speaker:'S1',content:'שלום'},{speaker:'S1',content:'נכון'},{speaker:'S2',content:'כן'}];
  const res=[{p:0,sure:false},null,null];
  fillByLabel(lines,res);
  assert.equal(res[1].p,0);assert.equal(res[1].sure,false);assert.match(res[1].why,/רצף/);assert.equal(res[2],null);
});
