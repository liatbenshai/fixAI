import test from 'node:test';
import assert from 'node:assert/strict';
import {dateFromName,timeFromName} from '../lib/doc.js';

test('תאריך ושעה משם קובץ', () => {
  const n = '2023-03-07_11-24-30_אבא_00000519';
  assert.equal(dateFromName(n), '2023-03-07');
  assert.equal(timeFromName(n), '11:24');
  assert.equal(dateFromName('2023-03-07_11-24-30_אבא_00000519.mp3'), '2023-03-07');
  assert.equal(dateFromName('20230307_112430.m4a'), '2023-03-07');
  assert.equal(timeFromName('20230307_112430.m4a'), '11:24');
  assert.equal(dateFromName('דיון 2.12.26.m4a'), '2026-12-02');
  assert.equal(dateFromName('07-03-2023 09.05'), '2023-03-07');
  assert.equal(timeFromName('07-03-2023 09.05'), '09:05');
  assert.equal(dateFromName('2023.03.07'), '2023-03-07');
});
test('לא מזהה דברים שאינם תאריך', () => {
  assert.equal(dateFromName('2023-13-45_x'), null);
  assert.equal(dateFromName('הקלטה 00000519'), null);
  assert.equal(timeFromName('2023-03-07_25-99-00'), null);
  assert.equal(timeFromName('2023-03-07_אבא'), null);
});
