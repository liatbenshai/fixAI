import test from 'node:test';
import assert from 'node:assert';
import {pickSegment,unpackOutputs,levelTo,orderByEnergy,lookSingle,rms,SEG_MAX,peaks,encodeWav} from '../lib/overlapSep.js';

test('קטע ברירת מחדל: סביב המקום הנוכחי',()=>{
  const r=pickSegment({cur:100,dur:1000,loop:{}});
  assert.equal(r.start,97);assert.equal(r.end,105);assert.ok(r.ok);
});
test('קטע A-B שסומן נשמר, ומוגבל לעשרים שניות',()=>{
  assert.deepEqual(pickSegment({cur:0,dur:100,loop:{a:10,b:18}}),{start:10,end:18,ok:true,capped:false});
  const r=pickSegment({cur:0,dur:100,loop:{a:10,b:60}});
  assert.equal(r.end-r.start,SEG_MAX);assert.ok(r.capped);
});
test('בסוף ההקלטה הקטע לא חורג',()=>{
  const r=pickSegment({cur:98,dur:100,loop:{}});
  assert.equal(r.end,100);assert.ok(r.start>=0&&r.end-r.start>=7);
});
test('פלט [1,N,2] ו-[2,1,N] ושני טנזורים',()=>{
  const n=4;
  const a=unpackOutputs({dims:[1,n,2],data:Float32Array.from([1,10,2,20,3,30,4,40])},n);
  assert.deepEqual(Array.from(a[0]),[1,2,3,4]);assert.deepEqual(Array.from(a[1]),[10,20,30,40]);
  const b=unpackOutputs({dims:[2,1,n],data:Float32Array.from([1,2,3,4,10,20,30,40])},n);
  assert.deepEqual(Array.from(b[1]),[10,20,30,40]);
  const c=unpackOutputs([{data:new Float32Array(n).fill(1)},{data:new Float32Array(n).fill(2)}],n);
  assert.equal(c.length,2);assert.equal(c[1][0],2);
  assert.equal(unpackOutputs({dims:[1,3],data:new Float32Array(3)},n),null);
});
test('איזון עוצמה וסדר לפי אנרגיה',()=>{
  const mix=Float32Array.from({length:100},(_,i)=>Math.sin(i)*0.5);
  const quiet=Float32Array.from({length:100},(_,i)=>Math.sin(i)*0.01);
  const loud=Float32Array.from({length:100},(_,i)=>Math.sin(i*2)*2);
  const [x,y]=levelTo(mix,[quiet,loud]);
  assert.ok(Math.abs(rms(x)-rms(y))<1e-6);assert.ok(rms(x)<=rms(mix));
  assert.equal(orderByEnergy([quiet,loud])[0],loud);
  assert.ok(lookSingle([loud,quiet]));assert.ok(!lookSingle([loud,loud]));
});

import {planChunks,stitchChunks,WIN,OVL} from '../lib/overlapSep.js';
test('חלונות מכסים את כל הקטע',()=>{
  assert.deepEqual(planChunks(1000),[[0,1000]]);
  const n=WIN*3+500,p=planChunks(n);
  assert.equal(p[0][0],0);assert.equal(p[p.length-1][1],n);
  for(let i=1;i<p.length;i++)assert.ok(p[i][0]<p[i-1][1]);
});
test('חיבור חלונות מיישר דוברים שהתחלפו',()=>{
  const n=WIN*3,A=Float32Array.from({length:n},(_,i)=>Math.sin(i*0.05)),B=Float32Array.from({length:n},(_,i)=>Math.sin(i*0.13+1));
  const plan=planChunks(n);
  const chunks=plan.map(([s,e],ci)=>{const a=A.slice(s,e),b=B.slice(s,e);return ci%2?[b,a]:[a,b];});
  const [x,y]=stitchChunks(plan,chunks,n);
  let ea=0,eb=0;for(let i=0;i<n;i++){ea+=Math.abs(x[i]-A[i]);eb+=Math.abs(y[i]-B[i]);}
  assert.ok(ea/n<0.02&&eb/n<0.02,ea/n+' '+eb/n);
});

test('קטע ארוך יותר כשיש שרת הפרדה',()=>{
  const s=pickSegment({cur:10,dur:100,loop:{a:10,b:40},max:25});
  assert.equal(s.end-s.start,25);assert.equal(s.capped,true);
});

test('עמודות גל קול ו-WAV',()=>{
  const d=Float32Array.from({length:1000},(_,i)=>Math.sin(i/10)*(i<500?0.1:0.5));
  const p=peaks(d,10);assert.equal(p.length,10);assert.equal(Math.max(...p),1);assert.ok(p[0]<p[9]);
  const w=new DataView(encodeWav(d,16000));assert.equal(w.byteLength,44+2000);assert.equal(w.getUint32(24,true),16000);
  assert.equal(peaks(new Float32Array(0),4).join(),'0,0,0,0');
});
