import test from 'node:test';
import assert from 'node:assert/strict';
import {pendingWork,groupByJob,isPending,matchJob,jobNosOf} from '../lib/jobs.js';
const w=(name,m)=>({name,meta:m});
test('pendingWork', ()=>{
  const p=pendingWork({id:'f1',order:'77'},{jobNo:' 4512 ',due:'2027-01-05'});
  assert.equal(p.name,'עבודה 4512');assert.equal(p.meta.folder,'f1');assert.equal(p.meta.jobNo,'4512');
  assert.ok(isPending(p));assert.equal(p.raw,'');
});
test('groupByJob: ממתינות קודם, מספרים יורדים, בלי מספר בסוף', ()=>{
  const g=groupByJob([w('a',{jobNo:'100'}),w('b',{}),w('c',{jobNo:'200'}),w('d',{jobNo:'50',pending:true}),w('e',{jobNo:'100'})]);
  assert.deepEqual(g.map(x=>x.jobNo),['50','200','100','']);
  assert.equal(g[2].works.length,2);
});
test('matchJob and jobNosOf', ()=>{
  assert.ok(matchJob(w('x',{jobNo:'4512'}),'451'));assert.ok(!matchJob(w('x',{jobNo:'4512'}),'999'));assert.ok(matchJob(w('x',{}),''));
  assert.deepEqual(jobNosOf([w('a',{jobNo:'1'}),w('b',{jobNo:'1'}),w('c',{})]),['1']);
});
