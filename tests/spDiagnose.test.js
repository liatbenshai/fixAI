import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSnap} from '../lib/spSnap.js';
import {diagnose} from '../lib/spDiagnose.js';
const T=n=>'מילה'+n+' אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע';
const mk=(rows)=>buildSnap(rows.map(([name,from,i,cat,why])=>({name,from,text:T(i),cat:cat||1,why:why||''})),{keepWhy:true});
test('classifies wrong paragraphs by cause and counts',()=>{
  // 0 נכון, 1 הוצמד לקודם (was=דנה, now=רויטל, הקודם דנה), 2 הושלם לפי תווית, 3 דף המקליט
  const snap=mk([['דנה','S1',0],['דנה','S1',1],['דנה','S2',2,3],['דנה','S2',3,1,'דף המקליט: "x"']]);
  const paras=[{speaker:'דנה',text:T(0)},{speaker:'רויטל',text:T(1)},{speaker:'רויטל',text:T(2)},{speaker:'רויטל',text:T(3)}];
  const d=diagnose(snap,paras);
  assert.equal(d.assigned,4);assert.equal(d.wrong,3);
  const ids=Object.fromEntries(d.causes.map(c=>[c.id,c.n]));
  assert.equal(ids.prev,1);assert.equal(ids.sheet,1);assert.ok(ids.fill===1||ids.fillMixed===1);
});
test('merged final paragraph',()=>{
  const snap=mk([['דנה','S1',0],['רויטל','S1',1]]);
  const paras=[{speaker:'דנה',text:T(0)+' '+T(1)}];
  const d=diagnose(snap,paras);
  assert.equal(d.causes[0].id,'merged');
});
import {exportErrors} from '../lib/spDiagnose.js';
test('export shortens text unless full, and keeps context',()=>{
  const snap=mk([['דנה','S1',0],['דנה','S1',1],['דנה','S1',2]]);
  const paras=[{speaker:'דנה',text:T(0)},{speaker:'רויטל',text:T(1)},{speaker:'דנה',text:T(2)}];
  const a=JSON.parse(exportErrors(snap,paras,{full:false,ctx:1}).json);
  assert.equal(a.items.length,1);assert.equal(a.items[0].system,'דנה');assert.equal(a.items[0].correct,'רויטל');
  assert.match(a.items[0].text,/\.\.\.$/);assert.equal(a.items[0].before.length,1);assert.equal(a.items[0].after.length,1);
  const b=JSON.parse(exportErrors(snap,paras,{full:true,ctx:1}).json);assert.doesNotMatch(b.items[0].text,/\.\.\.$/);
});
test('run-fill simulation on a saved snapshot',()=>{
  const items=[['דנה','S1',0],['Speaker 1','S1',1],['דנה','S1',2],['רויטל','S2',3]].map(([name,from,i])=>({name,from,text:T(i),cat:1}));
  const snap=buildSnap(items,{keepWhy:true});
  const paras=[0,1,2,3].map(i=>({speaker:i===3?'רויטל':'דנה',text:T(i)}));
  const d=diagnose(snap,paras);
  assert.equal(d.runSim.n,1);assert.equal(d.runSim.ok,1);
});
