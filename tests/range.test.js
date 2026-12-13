import test from 'node:test';
import assert from 'node:assert/strict';
import {parseClock,clock,rangeOf,rangeNote,metaWithRange} from '../lib/range.js';
test('parseClock',()=>{
  assert.equal(parseClock('12:30'),750);assert.equal(parseClock('01:02:03'),3723);
  assert.equal(parseClock(''),null);assert.equal(parseClock('abc'),null);assert.equal(parseClock('1:75'),null);
});
test('note and range',()=>{
  assert.equal(rangeOf({}),null);
  const m=metaWithRange({a:1},'05:00','01:10:00');
  assert.deepEqual(m.range,{start:300,end:4200});
  assert.equal(rangeNote(m),'לבקשת מזמין העבודה תומלל מנקודת זמן 00:05:00 עד נקודת זמן 01:10:00');
  assert.equal(metaWithRange(m,'','').range,undefined);
  assert.equal(metaWithRange({},'10:00','05:00'),null);
  assert.match(rangeNote({range:{start:60},duration:600}),/עד נקודת זמן 00:10:00/);
});
