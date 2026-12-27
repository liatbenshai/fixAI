import test from 'node:test';
import assert from 'node:assert';
import {planSegments,classify,centroid} from '../lib/voiceId.js';

const L=(t,speaker,ver=false)=>({t,speaker,ver,text:'x'});
test('פסקאות קצרות או בלי זמן לא נבדקות',()=>{
  const p=planSegments([L(0,'א'),L(1,'ב'),{t:null,speaker:'א'},L(20,'ב')],30);
  assert.deepEqual(p.map(x=>x.i),[1,3]);   // 0 קצר מדי (שנייה), 2 בלי זמן
});
test('הקטע שנשלח פנימי ולא עובר שמונה שניות',()=>{
  const p=planSegments([L(0,'א'),L(60,'ב')],70);
  assert.equal(p[0].a,6);assert.equal(p[0].b,14);
});
test('סיווג: הצעה רק כשהמרווח ברור והפסקה ארוכה',()=>{
  const lines=[L(0,'א',true),L(10,'ב',true),L(20,'ב'),L(30,'א'),L(40,'א'),L(44,'ב')];
  const items=[0,1,2,3,4,5].map(i=>({i,a:0,b:5,d:i===5?3:8}));
  const A=[1,0],B=[0,1];
  const embs=[A,B,A,A,[0.7,0.72],A];
  const r=classify(lines,items,embs);
  assert.ok(r.ok);
  const st=Object.fromEntries(r.rows.map(x=>[x.i,x.status]));
  assert.equal(st[2],'diff');   // תווית ב', הקול של א'
  assert.equal(st[3],'same');
  assert.equal(st[4],'unsure'); // באמצע
  assert.equal(st[5],'unsure'); // קצר מדי להצעה
});
test('בלי שני דוברים מאומתים לא משווים',()=>{
  const lines=[L(0,'א',true),L(10,'ב')];
  const r=classify(lines,[{i:0,d:8},{i:1,d:8}],[[1,0],[0,1]]);
  assert.equal(r.ok,false);
});
test('centroid מנורמל',()=>{const c=centroid([[3,0],[3,0]]);assert.equal(c[0],1);});

import {mp3Info,byteAt} from '../lib/mp3slice.js';
test('mp3: קצב קבוע וחישוב מיקום לפי זמן',()=>{
  const u=new Uint8Array(2000);u.set([0xff,0xfb,0x90,0x00],0);   // MPEG1 שכבה 3, 128kbps, 44.1k
  const i=mp3Info(u);assert.ok(i.ok);assert.equal(i.bytesPerSec,16000);assert.equal(byteAt(i,10),160000);
});
test('mp3: Xing הוא קצב משתנה',()=>{
  const u=new Uint8Array(2000);u.set([0xff,0xfb,0x90,0x00],0);u.set([0x58,0x69,0x6e,0x67],36);
  assert.equal(mp3Info(u).ok,false);
});
test('mp3: תג ID3 מדלגים עליו',()=>{
  const u=new Uint8Array(3000);u.set([0x49,0x44,0x33,4,0,0,0,0,0x01,0x00],0);   // גודל 128
  u.set([0xff,0xfb,0x90,0x00],138);
  assert.equal(mp3Info(u).dataStart,138);
});
