import test from 'node:test';
import assert from 'node:assert/strict';
import {measurePitch} from '../lib/speakerV2/pitchEvidence.js';
import {selfGender,genderEvidence,rosterGenders} from '../lib/speakerV2/genderEvidence.js';
import {buildEvidenceReview} from '../lib/speakerV2/evidenceReview.js';
import {readFileSync} from 'node:fs';

const audio=(hz,seconds=4)=>Float32Array.from({length:16000*seconds},(_,i)=>0.12*Math.sin(2*Math.PI*hz*i/16000)+0.025*Math.sin(4*Math.PI*hz*i/16000));
const pitch=(hz)=>measurePitch(audio(hz),0,4);
const roster=[{name:'דני',gender:'m'},{name:'רונית',gender:'f'},{name:'דובר 3',gender:''}];
const of=rosterGenders(roster);
const l=(text,speaker='דני',ver=false)=>({speaker,text,t:0,ver});
const acoustic=g=>({clip:{pitch:{tendency:g,median:g==='m'?110:240}}});
test('תדר יסוד נמדד בפועל על אותות סינתטיים, עם אזור ביניים ללא הכרעה',()=>{
  for(const [hz,g] of [[110,'m'],[170,null],[240,'f']]){
    const p=pitch(hz);assert.ok(p);assert.ok(Math.abs(p.median-hz)<3);assert.equal(p.tendency,g);
  }
});
test('שקט, רעש, מקטע לא תקף ותחום מעורב אינם מספקים רמז אמין',()=>{
  assert.equal(measurePitch(new Float32Array(64000),0,4),null);
  let seed=3;const noise=Float32Array.from({length:64000},()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296*0.2-0.1;});
  assert.equal(measurePitch(noise,0,4),null);
  assert.equal(measurePitch(audio(110),2,8),null);
  const mix=audio(110);mix.set(audio(240,2),32000);
  assert.equal(measurePitch(mix,0,4)?.tendency,null);
});
test('גוף ראשון בלבד; פנייה, ציטוט והערת תיעוד מוחרגים',()=>{
  assert.equal(selfGender('את חושבת שאנחנו צריכים ללכת?').length,0);
  for(const text of ['היא אמרה לי, אני חושבת שאנחנו צריכים ללכת.','היא אמרה: "אני חושבת"','״אני חושבת״','״אני רוצה. אני חושבת״','[אני חושבת]']){
    assert.equal(selfGender(text).length,0,text);
  }
  assert.deepEqual(selfGender('אני לא חושבת')[0].word,'חושבת');
});
test('אי התאמה בגוף ראשון מציעה חלופה להאזנה, גם לאדם מאומת מבלי לשנות דבר',()=>{
  const row=l('אני חושבת', 'דני', true);
  const g=genderEvidence(row,acoustic('m'),of);
  assert.equal(g.basis,'verified');assert.equal(g.candidates[0].fix,'חושב');
  assert.equal(row.text,'אני חושבת');assert.equal(row.ver,true);
});
test('תיקון עצמי, חפיפה, סתירה קולית וסתירה בין שמות אינם גורמים להחלפה',()=>{
  assert.equal(genderEvidence(l('אני חושבת, אני חושב'),acoustic('m'),of).candidates.length,0);
  assert.equal(genderEvidence(l('אני חושבת... חושב שצריך ללכת'),acoustic('m'),of).candidates.length,0);
  assert.equal(genderEvidence({...l('אני חושבת'),overlap:'marked'},acoustic('m'),of),null);
  assert.equal(genderEvidence(l('אני חושבת'),acoustic('f'),of).voiceConflict,true);
  assert.equal(genderEvidence(l('אני חושבת'),acoustic('f'),of).candidates.length,0);
  const g=genderEvidence(l('אני חושב'),{...acoustic('f'),best:'רונית',referenceKind:'verified'},of);
  assert.equal(g.labelConflict,true);assert.equal(g.matchedGender,'f');assert.equal(g.candidates.length,0);
});
test('רמז קולי לדובר שמינו לא ידוע מוצג בלי שיוך זהות',()=>{
  const g=genderEvidence(l('בסדר גמור','דובר 3'),acoustic('f'),of);
  assert.equal(g.acoustic,'f');assert.equal(g.assigned,null);assert.equal(g.matched,null);
  assert.equal(g.candidates.length,0);
  assert.equal(rosterGenders([{name:'א',gender:'m'},{name:'א',gender:'f'}])('א'),null);
});
test('סקירה משולבת מציגה אי התאמה, טווח האזנה לפסקה, ושומרת אימות',()=>{
  const row=l('אני חושבת','דני',true),rows=[row,{...l('בסדר','רונית'),t:65}];
  const review=buildEvidenceReview(rows,{rows:[{i:0,...acoustic('m')}]},roster,[],null,{end:70});
  assert.equal(review[0].gender.candidates[0].fix,'חושב');
  assert.deepEqual(review[0].genderAudio,{a:0,b:45,limited:true});
  assert.equal(review[0].verified,true);assert.deepEqual(review[0].options,[]);
});
test('סקירה מקומית אינה מציעה שינוי שיוך, גם כשיש רמז תוכני',()=>{
  const rows=[l('שמי רונית ואני חושבת'),{...l('בסדר','רונית'),t:8}];
  const review=buildEvidenceReview(rows,{rows:[{i:0,...acoustic('m')}]},roster,[],null,{onlyGender:true,end:10});
  assert.equal(review.length,1);assert.equal(review[0].preferred,null);assert.deepEqual(review[0].options,[]);
  assert.equal(review[0].gender.contextConflict,true);
  assert.equal(review[0].gender.candidates.length,0);
});
test('מסלול מקומי מסתיים לפני כל קריאה לשרת הקול, ונתון המין נכלל בתצלום לבדיקת תוקף',()=>{
  const s=readFileSync(new URL('../components/work/speakers/useVoiceId.js',import.meta.url),'utf8');
  assert.ok(s.indexOf('if(genderOnly){')<s.indexOf("fetch('/api/voiceid'"));
  assert.ok(s.slice(s.indexOf('if(genderOnly){'),s.indexOf("fetch('/api/voiceid'")).includes('return;'));
  assert.match(s,/\{name,full,role,label,gender\}/);
});
