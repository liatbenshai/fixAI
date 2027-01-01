import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSnap} from '../lib/spSnap.js';
import {orderSim} from '../lib/spDiagnose.js';
const T=['אחת שתיים שלוש ארבע חמש שש','שבע שמונה תשע עשר אחד עשר','אני רוצה להגיד עוד משהו חשוב כאן','נושא אחר לגמרי בא עכשיו פה','סיכום אחרון של הדיון הזה כאן'];
test('order simulation measures fills against the final text',()=>{
  const items=[{name:'דנה',text:T[0],cat:1,from:'Speaker 1'},{name:'Speaker 2',text:T[1],cat:0,from:'Speaker 2'},{name:'דנה',text:T[2],cat:1,from:'Speaker 1'},{name:'Speaker 2',text:T[3],cat:0,from:'Speaker 2'},{name:'דנה',text:T[4],cat:1,from:'Speaker 1'}];
  const snap=buildSnap(items,{keepWhy:true});
  const paras=[{speaker:'דנה',text:T[0]},{speaker:'רן',text:T[1]},{speaker:'דנה',text:T[2]},{speaker:'רן',text:T[3]},{speaker:'דנה',text:T[4]}];
  const lines=items.map(i=>({speaker:i.from,content:i.text}));
  const sheet={rows:[{name:'דנה',words:''},{name:'רן',words:''},{name:'דנה',words:''},{name:'רן',words:''},{name:'דנה',words:''}]};
  // בשנוי שמות: רן ברשימת האנשים של התמונה
  snap.n.push('רן');
  const r=orderSim(snap,paras,lines,sheet);
  assert.ok(!r.skip,r.skip);
  assert.equal(r.all.n,2);assert.equal(r.all.ok,2);
});
test('raw lines without real text are skipped like the snapshot does',()=>{
  const items=[{name:'דנה',text:T[0],cat:1,from:'Speaker 1'},{name:'Speaker 2',text:T[1],cat:0,from:'Speaker 2'},{name:'דנה',text:T[2],cat:1,from:'Speaker 1'}];
  const snap=buildSnap(items,{keepWhy:true});snap.n.push('רן');
  const paras=[{speaker:'דנה',text:T[0]},{speaker:'רן',text:T[1]},{speaker:'דנה',text:T[2]}];
  const lines=[{speaker:'Speaker 1',content:T[0]},{speaker:'Speaker 2',content:'...'},{speaker:'Speaker 2',content:T[1]},{speaker:'Speaker 1',content:T[2]}];
  const sheet={rows:[{name:'דנה',words:''},{name:'רן',words:''},{name:'דנה',words:''}]};
  const r=orderSim(snap,paras,lines,sheet);
  assert.ok(!r.skip,r.skip);assert.equal(r.all.ok,1);
});
