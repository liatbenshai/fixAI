import test from 'node:test';
import assert from 'node:assert/strict';
import {missingAttendees} from '../lib/names.js';

test('a speaker deleted from this work does not come back from the client list',()=>{
  const settings={folders:[]};
  const work={meta:{client:[{name:'שלומית חזות'},{name:'דנה לוי'}],dropped:['דנה לוי']}};
  const r=missingAttendees(settings,work,[]).map(p=>p.name);
  assert.deepEqual(r,['שלומית חזות']);
});
