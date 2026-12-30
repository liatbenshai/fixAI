import test from 'node:test';
import assert from 'node:assert/strict';
import {learnFromPair,ruleKey} from '../lib/learn.js';
import {buildProposal,applyApproval,mergeRejected} from '../lib/learnReview.js';

const L0=()=>learnFromPair('הלכנו אל מועץ העיר ואל מועץ העיר שוב','הלכנו אל מועצת העיר ואל מועצת העיר שוב',[],[]);

test('הצעה מציגה כל החלפה עם ספירה',()=>{
  const p=buildProposal(L0(),[],[]);
  assert.ok(p.items.length>=1);
  assert.ok(p.items[0].isNew);
  assert.ok(p.items[0].count>=1);
});
test('מה שלא אושר לא נכנס, ונרשם כנדחה',()=>{
  const L=L0(),p=buildProposal(L,[],[]);
  const r=applyApproval(L,p,{approved:[]});
  assert.equal(r.L.candidates.length,0);
  assert.equal(Object.keys(r.L.fixed).length,0);
  assert.equal(r.rejected.length,p.items.length);
});
test('מה שאושר נשאר',()=>{
  const L=L0(),p=buildProposal(L,[],[]);
  const r=applyApproval(L,p,{approved:p.items.map(i=>i.key)});
  assert.equal(r.L.candidates.length,L.candidates.length);
  assert.equal(r.rejected.length,0);
});
test('נדחה בעבר לא מוצע שוב ולא נלמד',()=>{
  const L=L0(),k=ruleKey(L.candidates[0].wrong,L.candidates[0].right);
  const p=buildProposal(L,[],[k]);
  assert.ok(!p.items.some(i=>i.key===k));
  const r=applyApproval(L,p,{approved:p.items.map(i=>i.key)});
  assert.ok(!r.L.candidates.some(c=>ruleKey(c.wrong,c.right)===k));
});
test('כלל קיים שנדחה לא מקבל חיזוק',()=>{
  const L=L0(),c=L.candidates[0],k=ruleKey(c.wrong,c.right);
  const rules=[{wrong:c.wrong,right:c.right,source:'edit',fixed:1,kept:0}];
  const Lx=learnFromPair('הלכנו אל מועץ העיר ואל מועץ העיר שוב','הלכנו אל מועצת העיר ואל מועצת העיר שוב',rules,[]);
  assert.ok(Lx.fixed[k]);
  const p=buildProposal(Lx,rules,[]);
  const r=applyApproval(Lx,p,{approved:[]});
  assert.equal(r.L.fixed[k],undefined);
});
test('mergeRejected בלי כפילויות',()=>{assert.deepEqual(mergeRejected(['a'],['a','b']),['a','b']);});
