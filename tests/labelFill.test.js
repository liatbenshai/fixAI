import test from 'node:test';
import assert from 'node:assert/strict';
import {fillByLabel} from '../lib/labelFill.js';
const LONG='מילה '.repeat(14).trim();
const L=s=>s.map(speaker=>({speaker,content:LONG}));
// תווית צמודה (רצף) מושלמת בנפרד; כאן כל פסקה של S1 מופרדת בפסקה של תווית אחרת, כדי לבדוק רק את ההשלמה הכללית
const sep=(n,lab)=>{const out=[];for(let i=0;i<n;i++){out.push({speaker:lab,content:LONG});out.push({speaker:'X'+i,content:LONG});}return out;};
test('fills no-evidence paragraphs by a proven label, yellow',()=>{
  const lines=sep(7,'S1');const res=lines.map(()=>null);
  [0,2,4,6,8].forEach(i=>{res[i]={p:0,sure:true};});
  const r=fillByLabel(lines,res);
  assert.equal(res[10].p,0);assert.equal(res[10].sure,false);
  assert.equal(r.filled,2);
});
test('a label shared by two people is not filled',()=>{
  const lines=L(['S1','S1','S1','S1']);
  const res=[{p:0,sure:true},{p:1,sure:true},{p:0,sure:true},null];
  fillByLabel(lines,res);assert.equal(res[3],null);
});

test('short paragraphs are filled as yellow suggestions, and the minimum can be raised',()=>{
  const mk=()=>{const lines=sep(6,'S1');lines[10]={speaker:'S1',content:'נכון נכון'};const res=lines.map(()=>null);[0,2,4,6,8].forEach(i=>{res[i]={p:0,sure:true};});return {lines,res};};
  const a=mk();fillByLabel(a.lines,a.res);assert.equal(a.res[10].p,0);assert.equal(a.res[10].sure,false);
  const b=mk();fillByLabel(b.lines,b.res,13);assert.equal(b.res[10],null);
});
test('label fill of a mixed label lists the runner-up as alt',()=>{
  const lines=[];const res=[];
  for(let i=0;i<20;i++){lines.push({speaker:'S1',content:'אחד שניים שלושה ארבעה חמישה שישה שבעה שמונה תשעה עשרה אחד עשר שנים עשר שלושה עשר'});res.push({p:0,sure:true});}
  for(let i=0;i<2;i++){lines.push({speaker:'S1',content:'x y z'});res.push({p:1,sure:true});}
  lines.push({speaker:'S1',content:'שלום'});res.push(null);
  fillByLabel(lines,res);
  assert.equal(res[22].p,0);assert.deepEqual(res[22].alt,[1]);
});
