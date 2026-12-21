import test from 'node:test';
import assert from 'node:assert/strict';
import {runPipeline} from '../lib/engine.js';
import {KNOWN_FIXES,withKnown} from '../lib/knownFixes.js';

const run=txt=>runPipeline('דובר 1: '+txt,{opts:{},alwaysRules:withKnown([]).filter(r=>r.mode!=='off').map(r=>({find:r.wrong,replace:r.right,word:r.word})),speakerMap:{},genderMap:{}}).lines.map(l=>l.content).join(' ').replace(/[\u2066-\u2069]/g,'');

test('known phrase fixes, with prefixes',()=>{
  assert.match(run('אבקש להרחיב את הירייה בעניין הזה'),/להרחיב את היריעה/);
  assert.match(run('הוגש כתב טביעה מתוקן'),/כתב תביעה/);
  assert.match(run('לפי כתב הטביעה שהוגש'),/כתב התביעה/);
  assert.match(run('אלה עניינים שעשויים במחלוקת בין הצדדים'),/ששנויים במחלוקת/);
  assert.match(run('זו טעות צופר ברורה'),/טעות סופר/);
});
test('nearby valid text is left alone',()=>{
  assert.doesNotMatch(run('הירייה נשמעה מרחוק'),/היריעה/);
  assert.doesNotMatch(run('כתב תביעה'),/טביעה/);
});
test('her own rule for the same phrase wins',()=>{
  const mine=[{wrong:'כתב טביעה',right:'כתב אחר',source:'manual',mode:'auto'}];
  assert.equal(withKnown(mine).filter(r=>r.wrong==='כתב טביעה').length,1);
  assert.ok(KNOWN_FIXES.length>=5);
});
