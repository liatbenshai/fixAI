import test from 'node:test';
import assert from 'node:assert/strict';
import {recordingMeta,recordingEditBlocked} from '../lib/recordingAttachment.js';
import {readFileSync} from 'node:fs';

const old={audioName:'wrong.mp3',audioSize:42,duration:3651,fLen:'01:00:51',lastPos:{t:35,p:2},ranges:[{start:10,end:50}],review:{done:2},parts:[],backups:[],notes:'עברית'};
const kept={lastPos:old.lastPos,ranges:old.ranges,review:old.review,parts:[],backups:[],notes:'עברית'};
test('detach removes exactly recording metadata, preserves every other field and does not mutate original',()=>{
  assert.deepEqual(recordingMeta(old,null),kept);
  assert.equal(old.audioName,'wrong.mp3');
  assert.equal(old.lastPos.t,35);
});
test('replace stores identity and drops stale duration until new audio metadata arrives',()=>{
  const f={name:'correct.wav',size:12345};
  assert.deepEqual(recordingMeta(old,f,null),{...kept,audioName:f.name,audioSize:f.size});
  assert.deepEqual(recordingMeta(old,f,120),{...kept,audioName:f.name,audioSize:f.size,duration:120,fLen:'00:02:00'});
});
test('same filename does not preserve obsolete size or duration',()=>{
  const next=recordingMeta(old,{name:old.audioName,size:84},42);
  assert.equal(next.audioSize,84);assert.equal(next.duration,42);
  assert.equal(recordingMeta(old,{name:'new',size:1},Infinity).duration,undefined);
});
test('protects complex recording timeline',()=>{
  assert.equal(recordingEditBlocked(old),false);
  assert.equal(recordingEditBlocked({parts:[{dur:3}]}),true);
  assert.equal(recordingEditBlocked({backups:[{offset:3}]}),true);
  assert.equal(recordingEditBlocked(null),false);
});
test('player keeps selection and detach controls outside empty-player condition',()=>{
  const src=readFileSync(new URL('../components/work/PlayerBar.js',import.meta.url),'utf8');
  const i=src.indexOf('{!src?null');
  assert.ok(i>0);
  assert.ok(src.indexOf('id="wsAudioIn"')<i);
  assert.ok(src.indexOf('onClick={openAudio}')<i);
  assert.ok(src.indexOf('onClick={detachRecording}')<i);
});
test('replacement local handle deletion is limited to the attachment key',()=>{
  const src=readFileSync(new URL('../lib/audio.js',import.meta.url),'utf8');
  assert.match(src,/updateRecordingHandle\(key,handle\).*st\.put\(handle,key\):st\.delete\(key\)/);
});
