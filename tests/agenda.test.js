import test from 'node:test';import assert from 'node:assert/strict';
import {parseAgendaText,agendaHeading} from '../lib/agenda.js';
test('parse',()=>{assert.deepEqual(parseAgendaText('1. אישור פרוטוקול\n\n2) תקציב\n- שונות'),['אישור פרוטוקול','תקציב','שונות']);});
test('heading',()=>{const a=['אישור פרוטוקול','תקציב'];
  assert.deepEqual(agendaHeading('סעיף 2:',a),{lvl:1,n:2,title:'תקציב'});
  assert.deepEqual(agendaHeading('סעיף מספר 1:',a),{lvl:1,n:1,title:'אישור פרוטוקול'});
  assert.equal(agendaHeading('סעיף 5:',a),null);assert.equal(agendaHeading('סעיף 2: משהו',a),null);});
