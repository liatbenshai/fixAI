import test from 'node:test';
import assert from 'node:assert/strict';
import {diffArrays} from 'diff';
import {diffTokens} from '../lib/diffTokens.js';
import {learnFromPair} from '../lib/learn.js';

let seed=99;const rnd=()=>(seed=(seed*1664525+1013904223)%4294967296)/4294967296;
const vocab=Array.from({length:3000},(_,i)=>'מ'+i.toString(36));
const makeA=n=>Array.from({length:n},()=>vocab[Math.floor(rnd()*vocab.length)]);
const edit=(A,frac)=>{const B=[];for(const w of A){const r=rnd();if(r<frac/3)continue;if(r<frac*2/3){B.push(w+'x');continue;}if(r<frac){B.push(w,'חדש');continue;}B.push(w);}return B;};
function rebuild(parts){const a=[],b=[];parts.forEach(p=>{if(!p.added)a.push(...p.value);if(!p.removed)b.push(...p.value);});return [a,b];}
const changed=parts=>parts.reduce((n,p)=>n+((p.added||p.removed)?p.count:0),0);

test('diffTokens: שחזור מלא של שני הצדדים, בגדלים ובשיעורי שינוי שונים',()=>{
  for(const [n,f] of [[10,0.3],[2000,0.1],[8000,0.01],[8000,0.05],[8000,0.3],[20000,0.15]]){
    const A=makeA(n),B=edit(A,f);
    const [ra,rb]=rebuild(diffTokens(A,B));
    assert.deepEqual(ra,A);assert.deepEqual(rb,B);
  }
});
test('diffTokens: מספר השינויים קרוב ל-diffArrays המדויקת',()=>{
  const A=makeA(9000),B=edit(A,0.02);
  const exact=changed(diffArrays(A,B)),fast=changed(diffTokens(A,B));
  assert.ok(fast<=exact*1.1+20,`exact ${exact} fast ${fast}`);
});
test('diffTokens: תמליל של 6.5 שעות עם 15% שינויים נגמר תוך שניות, לא דקות',()=>{
  const A=makeA(126000),B=edit(A,0.15);
  const t=Date.now();const parts=diffTokens(A,B);
  assert.ok(Date.now()-t<8000,'לקח '+(Date.now()-t)+' ms');
  const [ra,rb]=rebuild(parts);assert.equal(ra.length,A.length);assert.deepEqual(rb,B);
});
test('learnFromPair: עריכה כבדה בקובץ ארוך עדיין לומדת תיקון חוזר',()=>{
  const base=makeA(40000).map((w,i)=>i%50===7?'הושאר':w);
  const fin=base.map(w=>w==='הושאר'?'אושר':w);
  const L=learnFromPair(base.join(' '),fin.join(' '),[],[]);
  const c=L.candidates.find(x=>x.wrong==='הושאר'&&x.right==='אושר');
  assert.ok(c&&c.count>=700,'count '+(c&&c.count));
});
