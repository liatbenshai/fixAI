import test from 'node:test';
import assert from 'node:assert/strict';
import {alignSheet} from '../lib/recorderSheet.js';
const lines=[{speaker:'S1',content:'שלום לכולם אני רוצה להתחיל את הישיבה של היום'},{speaker:'S2',content:'עוד הערה אחת קטנה לפני שמתחילים'},{speaker:'S1',content:'בסדר גמור נמשיך לסעיף הראשון בסדר היום'}];
test('short sheet rows (1-2 words) are not anchored, long rows are',()=>{
  const a=alignSheet(lines,{rows:[{name:'דנה',words:'עוד הערה'},{name:'דנה',words:'שלום לכולם אני רוצה להתחיל'}]});
  assert.equal(a.length,1);assert.equal(a[0].name,'דנה');assert.equal(a[0].i,0);
});
