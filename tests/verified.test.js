import test from 'node:test';
import assert from 'node:assert/strict';
import {runSmartLines} from '../lib/smartSpeakers.js';
import {setVerified,setSpeakerOn,isVerified,VERIFIED_TITLE} from '../components/work/dom.js';

const fakeP=()=>{const attrs={};return {dataset:new Proxy({},{set(t,k,v){t[k]=v;attrs[k]=v;return true;},deleteProperty(t,k){delete t[k];return true;}}),title:'',
  removeAttribute(n){const k=n.replace(/^data-/,'');delete this.dataset[k];if(n==='title')this.title='';}};};

const people=[{name:'היועץ המשפטי',role:'יועץ משפטי'},{name:'התובע',role:'תובע'},{name:'המזכירה',role:'מזכירת בית הדין'}];
const lines=[0,1,2,3].map(i=>({li:i,speaker:'Speaker '+(i%2+1),content:'טקסט '+i,t:i*10}));

test('verified paragraph is immutable and reaches Claude as a final anchor',async()=>{
  const bodies=[];
  global.fetch=async(url,o)=>{const b=JSON.parse(o.body);bodies.push(b);
    // Claude "tries" to change the verified paragraph and decides the rest
    return {ok:true,json:async()=>({assign:b.lines.map(l=>({i:l.i,p:l.i===1?2:1,sure:true,why:'x'})),usage:{in:1,out:1}})};};
  const ls=lines.map((l,i)=>i===1?{...l,man:true,ver:true}:l);
  const r=await runSmartLines({lines:ls,client:people,ctx:{},pins:{1:0}});
  assert.equal(r.assign[1].p,0);
  assert.equal(r.assign[1].ver,true);
  assert.equal(r.assign[1].sure,true);
  assert.equal(r.assign[0].p,1);
  const a=bodies[0].anchors.find(x=>x.i===1);
  assert.equal(a.ver,true);
  assert.match(a.words,/מאומת/);
});
test('verified paragraph keeps its person even if Claude omits it',async()=>{
  global.fetch=async()=>({ok:true,json:async()=>({assign:[{i:0,p:1,sure:true,why:'x'}]})});
  const ls=lines.map((l,i)=>i===2?{...l,man:true,ver:true}:l);
  const r=await runSmartLines({lines:ls,client:people,ctx:{},pins:{2:2}});
  assert.equal(r.assign[2].p,2);assert.equal(r.assign[2].ver,true);
});
test('system calls cannot change a verified paragraph, a manual one can and clears it',()=>{
  const p=fakeP();setVerified(p,true);
  assert.equal(isVerified(p),true);assert.equal(p.title,VERIFIED_TITLE);
  assert.equal(setSpeakerOn(p,{name:'x'},false),false);   // זיהוי אוטומטי: נדחה
  assert.equal(isVerified(p),true);
  setVerified(p,false);
  assert.equal(isVerified(p),false);assert.equal(p.title,'');
});
