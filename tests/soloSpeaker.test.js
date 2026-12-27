import test from 'node:test';
import assert from 'node:assert/strict';
import {soloFactor,nextTurn,prevTurn,soloAction,speakerNames,DUCK} from '../lib/soloSpeaker.js';
const S=['א','א','ב','ג','א','ב','א'];
test('duck factor',()=>{
  assert.equal(soloFactor({name:'א',mode:'duck'},'ב'),DUCK);
  assert.equal(soloFactor({name:'א',mode:'duck'},'א'),1);
  assert.equal(soloFactor({name:'א',mode:'skip'},'ב'),1);
  assert.equal(soloFactor(null,'ב'),1);
});
test('nextTurn',()=>{
  assert.equal(nextTurn(S,0,'א'),4);assert.equal(nextTurn(S,2,'א'),4);
  assert.equal(nextTurn(S,4,'א'),6);assert.equal(nextTurn(S,6,'א'),-1);
  assert.equal(nextTurn(S,-1,'א'),0);assert.equal(nextTurn(S,0,''),-1);
});
test('prevTurn',()=>{
  assert.equal(prevTurn(S,5,'א'),4);assert.equal(prevTurn(S,4,'א'),0);
  assert.equal(prevTurn(S,1,'א'),-1);assert.equal(prevTurn(S,6,'ג'),3);
});
test('soloAction skip',()=>{
  const s={name:'א',mode:'skip'};
  assert.deepEqual(soloAction(S,0,s),{type:'play'});
  assert.deepEqual(soloAction(S,2,s),{type:'jump',index:4});
  assert.deepEqual(soloAction(S,5,s),{type:'jump',index:6});
  assert.deepEqual(soloAction(['א','ב'],1,s),{type:'end'});
  assert.deepEqual(soloAction(S,2,{name:'א',mode:'duck'}),{type:'play'});
  assert.deepEqual(soloAction(S,2,null),{type:'play'});
});
test('names',()=>{assert.deepEqual(speakerNames(['','א','ב','א']),['א','ב']);});
