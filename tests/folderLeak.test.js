import test from 'node:test';
import assert from 'node:assert/strict';
import {missingAttendees} from '../lib/names.js';
import {varsFor,inheritedVars} from '../lib/fields.js';
import {habitsForPrompt} from '../lib/speakerLearn.js';

const folder={id:'f1',client:[{name:'דנה לוי'},{name:'רן כהן'}],vars:{'מותב':'השופט א- יו"ר','מספר תיק':'123'}};
const settings={folders:[folder]};
const work={meta:{folder:'f1',client:[{name:'דנה לוי'}]}};

test('people from the previous discussion in the folder are not added to a new work',()=>{
  const names=missingAttendees(settings,work,[{name:'דנה לוי'}]).map(p=>p.name);
  assert.deepEqual(names,[]);
});
test('list fields (attendees, panel) are not inherited from the folder, fixed fields are',()=>{
  assert.deepEqual(inheritedVars(folder),{'מספר תיק':'123'});
  assert.deepEqual(varsFor(settings,work),{'מספר תיק':'123'});
  assert.equal(varsFor(settings,{meta:{folder:'f1',vars:{'מותב':'אחר'}}})['מותב'],'אחר');
});
test('an ID number field (header of the Technion page) is per work, not inherited from the folder',()=>{
  const f={id:'f2',vars:{'תעודת זהות':'328191028','מספר תיק':'7'}};
  assert.deepEqual(inheritedVars(f),{'מספר תיק':'7'});
  const w={meta:{folder:'f2',vars:{'תעודת זהות':'111222333'}}};
  assert.equal(varsFor({folders:[f]},w)['תעודת זהות'],'111222333');
});
test('speaking habits are sent only for people in this discussion',()=>{
  const habits={'דנה לוי':{openers:{'שלום':1}},'רן כהן':{openers:{'אז':1}}};
  assert.deepEqual(habitsForPrompt(habits,['דנה לוי']).map(h=>h.name),['דנה לוי']);
});
