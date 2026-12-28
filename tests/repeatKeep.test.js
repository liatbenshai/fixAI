import test from 'node:test';
import assert from 'node:assert/strict';
import {runPipeline,stripAll,setRepeatKeep,cleanRepeatWord} from '../lib/engine.js';

const run=txt=>stripAll(runPipeline('Speaker 1: (0:03) : '+txt,{opts:{},params:{},year:'2026',speakerMap:{'Speaker 1':'אלי'},genderMap:{}}).lines[0].content);
test('חריג שליאת הוסיפה: מילה כפולה בלי פסיק', () => {
  setRepeatKeep({repeatKeepAll:[]});
  assert.match(run('מאוד מאוד חשוב.'), /מאוד, מאוד/);
  setRepeatKeep({repeatKeepAll:['מאוד מאוד']});
  assert.doesNotMatch(run('מאוד מאוד חשוב.'), /מאוד, מאוד/);
  setRepeatKeep({repeatKeepAll:[]});
  assert.match(run('לאט לאט הלך.'),/לאט, לאט/);
  setRepeatKeep({});
  assert.doesNotMatch(run('לאט לאט הלך.'),/לאט, לאט/);
});
test('צמד נשמר כמילה אחת', () => {
  assert.equal(cleanRepeatWord('מאוד מאוד'), 'מאוד');
  assert.equal(cleanRepeatWord('כן לא'), '');
});
