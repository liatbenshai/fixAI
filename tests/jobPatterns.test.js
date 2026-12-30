import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregatePairs} from '../lib/jobPatterns.js';

const job=(n,extra='')=>({id:n,baseline:`דיברנו על מועץ העיר ${extra} והחלטנו להמשיך`,final:`דיברנו על מועצת העיר ${extra} והחלטנו להמשיך`});
test('תיקון שחוזר בשתי עבודות מופיע, ובעבודה אחת לא',()=>{
  const p=aggregatePairs([job(1,'אתמול'),job(2,'היום')],[]);
  assert.ok(p.some(x=>x.wrong==='מועץ'&&x.right==='מועצת'&&x.jobs===2));
  assert.equal(aggregatePairs([job(1)],[]).length,0);
});
test('כלל קיים מסומן',()=>{
  const p=aggregatePairs([job(1,'א'),job(2,'ב')],[{wrong:'מועץ',right:'מועצת',mode:'always',fixed:3}]);
  const x=p.find(y=>y.wrong==='מועץ');
  assert.equal(x.rule,'always');
});
