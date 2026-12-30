import test from 'node:test';
import assert from 'node:assert/strict';
import {staleInert} from '../lib/ruleCleanup.js';
const th={autoConf:.75,autoMin:2,flagConf:.25};
const old='2026-10-01T00:00:00Z',now=Date.parse('2026-12-30T00:00:00Z');
const R=o=>({id:Math.random()+'',wrong:'א',right:'ב',source:'edit',mode:'learn',fixed:1,kept:0,updated_at:old,contexts:{},...o});
test('חד-פעמי ישן ולא פועל נמחק',()=>assert.equal(staleInert([R({fixed:0})],th,now).length,1));
test('ידני, פעיל או חדש לא נמחקים',()=>{
  assert.equal(staleInert([R({source:'manual'}),R({fixed:3}),R({updated_at:'2026-12-20T00:00:00Z'}),R({mode:'always'})],th,now).length,0);
});
