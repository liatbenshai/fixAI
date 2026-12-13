import test from 'node:test';
import assert from 'node:assert/strict';
import {formatVisual,insertAfterIndex,isVideoFile,visualOf,DEFAULT_VISUAL} from '../lib/visual.js';

test('נוסח ברירת מחדל וזמן',()=>{
  assert.equal(formatVisual(' הדובר מצביע ',5,DEFAULT_VISUAL.format),'[תיאור חזותי: הדובר מצביע]');
  assert.equal(formatVisual('x',3725,'({זמן}) {טקסט}'),'(01:02:05) x');
  assert.equal(formatVisual('x',1,'בלי סימון'),'[תיאור חזותי: x]');   // נוסח בלי {טקסט} נופל לברירת המחדל
  assert.equal(visualOf({visual:{format:'a {טקסט}'}}).pause,true);
});
test('מקום ההערה לפי זמן',()=>{
  assert.equal(insertAfterIndex([null,0,10,null,20],12),2);
  assert.equal(insertAfterIndex([5,10],1),-1);
  assert.equal(insertAfterIndex([],1),-1);
});
test('זיהוי וידאו',()=>{
  assert.ok(isVideoFile({name:'a.mp4',type:'video/mp4'}));
  assert.ok(isVideoFile({name:'a.mov',type:''}));
  assert.ok(!isVideoFile({name:'a.mp3',type:'audio/mpeg'}));
  assert.ok(!isVideoFile({name:'a.m4a',type:''}));
  assert.ok(!isVideoFile(null));
});
