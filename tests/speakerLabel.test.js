import test from 'node:test';
import assert from 'node:assert';
import {renameSpeakersLabel} from '../lib/templateFields.js';
import {W} from '../lib/templateDom.js';
import {speakerLabel} from '../lib/export.js';

// DOM מינימלי: פסקה עם קטעי טקסט
const t=s=>({textContent:s,setAttribute(){}});
const doc=(...ps)=>{const P=ps.map(a=>({ts:a.map(t)}));
  return {P,getElementsByTagNameNS:(ns,n)=>ns===W?(n==='p'?P.map(p=>({getElementsByTagNameNS:(_,m)=>m==='t'?p.ts:[]})):[]):[]};};

test('דף לקוח: "דוברים:" הופך ל"דובר:" או "דוברת:" כשיש אחד',()=>{
  let d=doc(['דוברים: '],['שם הקובץ: ','x']);
  assert.ok(renameSpeakersLabel(d,speakerLabel(1,'')));
  assert.strictEqual(d.P[0].ts[0].textContent,'דובר: ');
  d=doc(['דוברים',':']);
  renameSpeakersLabel(d,speakerLabel(1,'f'));
  assert.strictEqual(d.P[0].ts[0].textContent,'דוברת');
  d=doc(['דוברים: ']);
  assert.strictEqual(renameSpeakersLabel(d,speakerLabel(2,'')),false);
  assert.strictEqual(d.P[0].ts[0].textContent,'דוברים: ');
});
