import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChanges,toCsv,diagnoseFixes,diagnosisText} from '../lib/fixExport.js';
const raw='דובר 1: (00:01) אה אנחנו הסכמנו שבעה אנשים הלכו לועדה\nדובר 2: כן כן בסדר גמור';
const baseline='אנחנו הסכמנו 7 אנשים הלכו לוועדה כן, כן בסדר גמור';
const final='אנחנו הסכמנו שבעה אנשים הלכו לוועדה כן כן בסדר גמורה ומיד';
const rules=[{wrong:'לועדה',right:'לוועדה',source:'learned',fixed:3,kept:0}];
test('classifies kept, reverted, modified and added',()=>{
  const rows=buildChanges({raw,baseline,final,rules});
  const by=Object.fromEntries(rows.map(r=>[r.from+'>'+r.to,r]));
  assert.equal(by['אה>'].status,'kept');assert.equal(by['אה>'].reason.id,'filler');
  assert.equal(by['שבעה>7'].status,'reverted');assert.equal(by['שבעה>7'].reason.id,'number');
  assert.equal(by['לועדה>לוועדה'].status,'kept');assert.equal(by['לועדה>לוועדה'].reason.id,'learnedAuto');
  assert.equal(by['כן>כן,'].status,'reverted');assert.equal(by['כן>כן,'].reason.id,'punct');
  assert.ok(rows.some(r=>r.status==='added'));
  const d=diagnoseFixes(rows);assert.equal(d.reverted,2);assert.ok(diagnosisText(d).includes('פיסוק'));
  const csv=toCsv(rows,{onlyDiff:true,ctx:2,maxChars:20});assert.ok(csv.startsWith('\ufeff'));assert.ok(!csv.includes('אה'));
});
