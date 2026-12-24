import test from 'node:test';
import assert from 'node:assert/strict';
import {packAud,unpackAud,effectiveRate,clampEq,clampLvl,clampSlow,sameAud} from '../lib/audioPrefs.js';
test('clamps',()=>{assert.equal(clampEq(99),12);assert.equal(clampEq('x'),0);assert.equal(clampLvl(9),3);assert.equal(clampSlow(0.1),0.3);assert.equal(clampSlow(2),0.95);});
test('pack drops defaults',()=>{
  assert.equal(packAud({audioMode:'off',bass:0,treble:0,lvl:1,slowRate:0.7,spGain:{}}),null);
  assert.deepEqual(packAud({audioMode:'speech',bass:5,treble:-3,lvl:1.5,spGain:{'דנה':2,'רון':1}}),{audioMode:'speech',bass:5,treble:-3,lvl:1.5,spGain:{'דנה':2}});
  assert.equal(packAud(null),null);
});
test('unpack fills defaults',()=>{
  const u=unpackAud(null);assert.equal(u.audioMode,'off');assert.equal(u.bass,0);assert.equal(u.lvl,1);assert.equal(u.slowOn,false);assert.deepEqual(u.spGain,{});
  assert.equal(unpackAud({bass:50,audioMode:'zzz'}).bass,12);assert.equal(unpackAud({audioMode:'zzz'}).audioMode,'off');
});
test('roundtrip',()=>{const a={audioMode:'clean',bass:4,slowRate:0.5,spGain:{'א':3}};assert.ok(sameAud(packAud(unpackAud(a)),a));});
test('effectiveRate',()=>{assert.equal(effectiveRate({rate:1.2}),1.2);assert.equal(effectiveRate({rate:1.2,slowOn:true,slowRate:0.6}),0.6);assert.equal(effectiveRate({}),1);});
