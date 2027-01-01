import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSnap} from '../lib/spSnap.js';
import {measureSnaps} from '../lib/speakerAccuracy.js';
import {snapCorrections} from '../lib/speakerFixes.js';
const items=[{name:'דנה',text:'שלום לכולם אני רוצה להתחיל את הישיבה'},{name:'רויטל',text:'כן בסדר אפשר להתחיל עכשיו'},{name:'דנה',text:'מצוין נעבור לסעיף הראשון בסדר היום'},{name:'דנה',text:'ידוע ומוסכם',fixed:true}];
const snap=buildSnap(items);
const paras=[{speaker:'דנה',text:items[0].text},{speaker:'דנה',text:items[1].text},{speaker:'דנה',text:items[2].text},{speaker:'מיכל',text:items[3].text}];
test('measures against the smart snapshot, skipping pinned',()=>{
  const r=measureSnaps([{name:'w',snap,paras}]);
  assert.equal(r.total,3);assert.equal(r.ok,2);assert.equal(r.pairs[0].was,'רויטל');assert.equal(r.pairs[0].now,'דנה');
});
test('corrections from snapshot',()=>{
  const c=snapCorrections(snap,paras);
  assert.equal(c.length,1);assert.equal(c[0].was,'רויטל');
});
test('raw lines merged into one final paragraph still match (shingles)',()=>{
  const sn=buildSnap([{name:'דנה',text:'שלום לכולם אני רוצה להתחיל את הישיבה'},{name:'רויטל',text:'כן בסדר אפשר להתחיל עכשיו בבקשה'}]);
  const merged=[{speaker:'דנה',text:'שלום לכולם אני רוצה להתחיל את הישיבה כן בסדר אפשר להתחיל עכשיו בבקשה'}];
  const r=measureSnaps([{name:'w',snap:sn,paras:merged}]);
  assert.equal(r.total,1);assert.equal(r.ok,0);   // פסקה סופית אחת נספרת פעם אחת, ושגויה אם אחת משורותיה שגויה
});
