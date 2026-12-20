import test from 'node:test';
import assert from 'node:assert/strict';
import {setVerified,setUnsure,isUnsure,isVerified,UNSURE_TITLE} from '../components/work/dom.js';
import {runSmartLines} from '../lib/smartSpeakers.js';

const fakeP=()=>({dataset:{},title:'',removeAttribute(n){delete this.dataset[n.replace(/^data-/,'')];if(n==='title')this.title='';}});

test('unsure is marked, titled and not an anchor', ()=>{
  const p=fakeP();p.dataset.spman='1';p.dataset.spchk='x';
  setUnsure(p,true);
  assert.equal(isUnsure(p),true);assert.equal(p.title,UNSURE_TITLE);
  assert.equal(p.dataset.spman,undefined);assert.equal(p.dataset.spchk,undefined);
});
test('unsure and verified exclude each other', ()=>{
  const p=fakeP();setVerified(p,true);
  setUnsure(p,true);assert.equal(isVerified(p),false);assert.equal(isUnsure(p),true);
  setVerified(p,true);assert.equal(isUnsure(p),false);assert.equal(isVerified(p),true);
});
test('clearing unsure keeps foreign titles', ()=>{
  const p=fakeP();setUnsure(p,true);setUnsure(p,false);
  assert.equal(isUnsure(p),false);assert.equal(p.title,'');
});
test('an unsure paragraph is open for smart identification (not pinned)', async()=>{
  const people=[{name:'ב"כ התובע'},{name:'השופט'}];
  const lines=[0,1].map(i=>({li:i,speaker:'Speaker '+(i+1),content:'טקסט '+i,t:i*10}));
  global.fetch=async(u,o)=>{const b=JSON.parse(o.body);return {ok:true,json:async()=>({assign:b.lines.map(l=>({i:l.i,p:1,sure:true,why:'x'})),usage:{in:1,out:1}})};};
  const r=await runSmartLines({lines:lines.map((l,i)=>i===0?{...l,unsure:true}:l),client:people,ctx:{},pins:{}});
  assert.equal(r.assign[0].p,1);
});
