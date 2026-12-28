import {test} from 'node:test';import assert from 'node:assert/strict';
import {isNoteText} from '../lib/doc.js';
test('הערה בשורה נפרדת',()=>{
  assert.ok(isNoteText('(מדברים יחד)'));
  assert.ok(isNoteText(' (מר שמואל הצטרף לישיבה) '));
  assert.ok(isNoteText('(מדברים יחד- לא ניתן לפענח (בוודאות))'));
  assert.ok(!isNoteText('הוא אמר (בשקט) משהו'));
  assert.ok(!isNoteText('(א) ואז (ב)'));
  assert.ok(!isNoteText('(א) ואז'));
  assert.ok(!isNoteText('()'));
});
