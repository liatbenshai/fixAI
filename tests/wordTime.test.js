import {test} from 'node:test';import assert from 'node:assert';
import {weight,snapToWordStart} from '../lib/wordTime.js';
test('נקודה ופסיק מוסיפים משקל',()=>{assert.ok(weight('שלום. מה')>weight('שלום מה'));assert.ok(weight('א, ב')>weight('א ב'));});
test('לחיצה באמצע מילה חוזרת לתחילתה',()=>{assert.equal(snapToWordStart('אני כן חל','ק רבע'),'אני כן ');assert.equal(snapToWordStart('אני כן ','חלק'),'אני כן ');});
