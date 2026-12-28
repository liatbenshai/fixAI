import test from 'node:test';
import assert from 'node:assert/strict';
import {parseClock,clock,rangeOf,rangesOf,snapToRanges,rangeNote,metaWithRange,metaWithRanges} from '../lib/range.js';
test('parseClock',()=>{
  assert.equal(parseClock('12:30'),750);assert.equal(parseClock('01:02:03'),3723);
  assert.equal(parseClock(''),null);assert.equal(parseClock('abc'),null);assert.equal(parseClock('1:75'),null);
});
test('note and range',()=>{
  assert.equal(rangeOf({}),null);
  const m=metaWithRange({a:1},'05:00','01:10:00');
  assert.deepEqual(m.ranges,[{start:300,end:4200}]);
  assert.equal(rangeNote(m),'לבקשת מזמין העבודה תומלל מנקודת זמן 00:05:00 עד נקודת זמן 01:10:00');
  assert.equal(metaWithRange(m,'','').ranges,undefined);
  assert.equal(metaWithRange({},'10:00','05:00'),null);
  assert.match(rangeNote({range:{start:60},duration:600}),/עד נקודת זמן 00:10:00/);
});

test('several ranges',()=>{
  const m=metaWithRanges({},[['20:00','25:00'],['','']
  ,['05:00','10:00'],['08:00','12:00']]);
  assert.deepEqual(m.ranges,[{start:300,end:720},{start:1200,end:1500}]);
  assert.deepEqual(rangeOf(m),{start:300,end:1500});
  assert.equal(metaWithRanges({},[['10:00','05:00']]),null);
  assert.match(rangeNote(m),/תומללו 2 קטעים.*קטע 1 מנקודת זמן 00:05:00 עד נקודת זמן 00:12:00; קטע 2 מנקודת זמן 00:20:00/);
});
test('old single range still read',()=>{
  assert.deepEqual(rangesOf({range:{start:60,end:120}}),[{start:60,end:120}]);
  assert.deepEqual(rangesOf({range:{start:0}}),[]);
});
test('snapToRanges',()=>{
  const r=[{start:300,end:720},{start:1200,end:1500}];
  assert.equal(snapToRanges(r,400),400);
  assert.equal(snapToRanges(r,100),300);
  assert.equal(snapToRanges(r,800),1200);
  assert.equal(snapToRanges(r,800,-1),720);
  assert.equal(snapToRanges(r,2000),1500);
  assert.equal(snapToRanges([],55),55);
});
