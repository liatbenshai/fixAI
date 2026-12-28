import test from 'node:test';
import assert from 'node:assert/strict';
import {combosOf,matches,conflicts,takenBy,comboOf,defaultsOf} from '../lib/shortcuts.js';

const ev=o=>({code:'',key:'',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false,...o});
test('ברירות המחדל של ליאת נשמרות',()=>{
  assert.deepEqual(combosOf({},'ac'),['F8','Ctrl+Digit4']);
  assert.ok(matches({},'ac',ev({key:'F8'})));
  assert.ok(matches({},'ac',ev({key:'4',code:'Digit4',ctrlKey:true})));
  assert.ok(matches({},'markVerified',ev({key:'F6',shiftKey:true})));
  assert.ok(!matches({},'markUnsure',ev({key:'F6',shiftKey:true})));
  assert.deepEqual(conflicts({}),{});
});
test('שינוי וכפילות',()=>{
  const s={shortcuts:{teach:['F8']}};
  assert.deepEqual(conflicts(s),{F8:['הוספה להחלפה האוטומטית','לימוד תיקון מילה']});
  assert.equal(takenBy({},'teach','F8'),'הוספה להחלפה האוטומטית');
  assert.equal(takenBy({},'teach','F11'),null);
  assert.equal(takenBy({},'teach','Alt+Digit3'),'הוספת תגית לפי מספרה');
});
test('מקשי פדל ישנים נשמרים',()=>{
  assert.deepEqual(defaultsOf('pedalPlay',{player:{keys:{play:'F5'}}}),['F5']);
  assert.deepEqual(combosOf({},'pedalBack'),['F2']);
});
test('צירוף מאירוע',()=>{assert.equal(comboOf(ev({key:'ה',code:'KeyH',ctrlKey:true})),'Ctrl+KeyH');});

test('קיצורי הנגן: ברירות מחדל ללא כפילויות, וזיהוי כפילות כשמשנים',()=>{
  assert.deepEqual(conflicts({}),{});
  assert.deepEqual(combosOf({},'loopA'),['Alt+KeyZ']);
  assert.equal(takenBy({},'audioClean','Alt+KeyV'),'הגברת דיבור (הפעלה וכיבוי)');
  assert.equal(matches({},'loopToggle',{code:'KeyC',key:'ב',altKey:true}),true);
});

test('Alt+A also marks verified speaker', ()=>{
  assert.ok(matches({},'markVerified',{code:'KeyA',key:'ש',altKey:true}));
});
