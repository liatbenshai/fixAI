import test from 'node:test';
import assert from 'node:assert/strict';
import {gainOf,withGain,clampGain} from '../lib/speakerGain.js';
test('clamp',()=>{assert.equal(clampGain(10),4);assert.equal(clampGain(0.1),0.5);assert.equal(clampGain('x'),1);});
test('gainOf',()=>{assert.equal(gainOf({'דנה':2},'דנה'),2);assert.equal(gainOf({},'דנה'),1);assert.equal(gainOf(null,null),1);});
test('withGain removes neutral',()=>{
  const m=withGain({},'דנה',2);assert.deepEqual(m,{'דנה':2});
  assert.deepEqual(withGain(m,'דנה',1),{});assert.deepEqual(withGain(m,'',3),m);
});
