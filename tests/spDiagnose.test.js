import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSnap} from '../lib/spSnap.js';
import {diagnose} from '../lib/spDiagnose.js';
const T=n=>'מילה'+n+' אחת שתיים שלוש ארבע חמש שש שבע';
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
