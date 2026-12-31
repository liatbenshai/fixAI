import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeAnchors,addManual,parseManual,fracFromTime,timeFromFrac} from '../lib/anchors.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
test('manual mark moves the highlight to the marked word',()=>{
  const pts=mergeAnchors([],addManual('',0.4,14),10,20);
  near(fracFromTime(pts,14,10,20),0.4);          // before: linear estimate would give 0.4 only at t=14 by luck; use a skewed case below
  near(fracFromTime(pts,12,10,20),0.2);
  near(fracFromTime(pts,17,10,20),0.4+0.6*(3/6));
});
test('skewed estimate is corrected',()=>{
  // linear: f=0.8 would be at t=18. She hears it at 12.
  const pts=mergeAnchors([],addManual('',0.8,12),10,20);
  near(fracFromTime(pts,12,10,20),0.8);
  near(timeFromFrac(pts,0.8,10,20),12);
});
test('manual wins over a conflicting raw anchor',()=>{
  const raw=[[0.5,13],[0.3,11]];   // 0.5 at 13 conflicts with manual 0.8 at 12
  const pts=mergeAnchors(raw,addManual('',0.8,12),10,20);
  assert.ok(pts.some(p=>p[0]===0.8&&p[1]===12));
  assert.ok(!pts.some(p=>p[0]===0.5));
  assert.ok(pts.some(p=>p[0]===0.3));
  for(let k=1;k<pts.length;k++){assert.ok(pts[k][0]>pts[k-1][0]&&pts[k][1]>=pts[k-1][1]);}
});
test('add replaces a nearby mark and keeps sorted',()=>{
  let s=addManual('',0.5,15);s=addManual(s,0.2,12);s=addManual(s,0.51,15.5);
  assert.deepEqual(parseManual(s),[[0.2,12],[0.51,15.5]]);
});
test('mark outside paragraph time is ignored',()=>{
  assert.equal(mergeAnchors([],'0.5:99',10,20),null);
});
