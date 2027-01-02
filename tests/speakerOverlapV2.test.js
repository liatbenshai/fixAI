import test from 'node:test';
import assert from 'node:assert/strict';
import {overlapMark,annotateOverlap,overlapOf} from '../lib/speakerV2/overlapMarks.js';
import {possibleCoactivity,activityTime} from '../lib/speakerV2/overlapActivity.js';
import {planVoiceV2} from '../lib/speakerV2/segments.js';
import {classifyVoiceV2} from '../lib/speakerV2/classify.js';
import {buildEvidenceReview} from '../lib/speakerV2/evidenceReview.js';
import {approvedChoices} from '../lib/speakerV2/reviewChoices.js';
import {sameLine} from '../lib/speakerV2/reviewGuard.js';
import {independentTurnAnchor} from '../lib/speakerV2/turnAnchors.js';
import {enrollmentCandidates,currentMemorySamples,embeddingKey,fileMark} from '../lib/speakerV2/memorySamples.js';

const line=(speaker,text,t,ver=false)=>({speaker,text,t,ver,chk:false});
const note=text=>line(null,text,null);
const A='דני כהן',B='רונית לוי',a=[1,0,0],b=[0,1,0];
const rows=[{name:A},{name:B}];
const clip=i=>({i,a:i*10+1,b:i*10+6,quality:{usable:true}});
const sampleOptions={identities:[{label:A,key:'danny',name:A}],workId:'w',workTitle:'ישיבה',file:{name:'f.wav',size:100,lastModified:1},scope:'c',model:embeddingKey({model:'test',model_version:'1'})};

test('דיבור חופף אינו קביעה שאין פענוח',()=>{
  for(const s of ['(מדברים יחד)','(מדברים ביחד)','[crosstalk]','(דיבור בו־זמני)','[overlapping speech]'])assert.equal(overlapMark(s),'marked');
  for(const s of ['(מדברים יחד- לא ניתן לפענח חד משמעית מה שנאמר)','(מדברים ביחד – לא ניתן לפענח מה נאמר)'])assert.equal(overlapMark(s),'unclear');
});
test('ביטוי רגיל בדיבור אינו הערת מתמללת',()=>{
  assert.equal(overlapMark('אם מדברים יחד קשה לשמוע'),null);
  assert.equal(overlapMark('(מדברים יחד על התקציב)'),null);
  assert.equal(overlapMark('אמר (מדברים יחד) עכשיו',true),null);
  assert.equal(overlapMark('[לא ברור]'),null);
  assert.equal(overlapMark('(מדברים יחד]'),null);
});
test('הערה סמוכה אינה משנה שמות, מילים או אינדקסים',()=>{
  const input=[line(A,'אני, אני חושב',0,true),note('(מדברים יחד)'),line(B,'אה, לא',10),line(A,'עוד דבר',20)];
  const snapshot=structuredClone(input),out=annotateOverlap(input);
  assert.deepEqual(input,snapshot);
  assert.deepEqual(out.map(({overlap,...p})=>p),[input[0],input[2],input[3]]);
  assert.deepEqual(out.map(overlapOf),['near-marked','near-marked',null]);
});
test('סימון בתוך פסקת דובר נשמר כולל הדברים המובנים',()=>{
  const text='כן, (מדברים ביחד) אה, כן, אני אומרת';
  const out=annotateOverlap([line(B,text,10)]);
  assert.equal(out[0].text,text);assert.equal(out[0].overlap,'marked');
});
test('הערה רחוקה דרך פסקה שאינה הערת חפיפה אינה מזהמת רצף',()=>{
  const out=annotateOverlap([line(A,'דברים',0),note('(מדברים יחד)'),note('סעיף 2'),line(B,'תשובה',10)]);
  assert.deepEqual(out.map(overlapOf),['near-marked',null]);
});
test('מקטעים מסומנים או סמוכים אינם נשלחים כדגימות ב-v2',()=>{
  const lines=annotateOverlap([line(A,'ראשון',0,true),line(B,'שני',10,true),note('(מדברים יחד)'),line(A,'שלישי',20),line(B,'רביעי',30,true)]);
  assert.deepEqual(planVoiceV2(lines,40).map(x=>x.i),[0,3]);
});
test('גם אם הגיעה דגימה מטעות מתכנון אחר, היא אינה פרופיל או מועמד לזיהוי',()=>{
  const lines=[line(A,'(מדברים יחד) כן',0,true),line(B,'נקי',10,true),line(A,'נקי',20),line(B,'(מדברים יחד) לא',30)];
  const r=classifyVoiceV2(lines,lines.map((_,i)=>clip(i)),[a,b,b,b]);
  assert.equal(r.profileCount,1);assert.deepEqual(r.rows.map(x=>x.i),[1,2]);assert.equal(r.rows[1].best,B);
});
test('אימות אינו הופך דיבור חופף לדגימת דובר נקייה או לעוגן רצף',()=>{
  const l=line(A,'(מדברים יחד) כן',0,true);
  assert.equal(independentTurnAnchor(l,{best:A,referenceKind:'verified'},null),null);
  assert.equal(enrollmentCandidates({...sampleOptions,lines:[l],items:[clip(0)],embs:[a]}).length,0);
});
test('הוספת סימון מאוחר מבטלת שימוש בזיכרון הנוכחי ובבקשה ישנה',()=>{
  const l=line(A,'כן',0,true);
  const samples=enrollmentCandidates({...sampleOptions,lines:[l],items:[clip(0)],embs:[a]});
  assert.equal(samples.length,1);
  const change={...l,overlap:'near-marked'};
  assert.equal(sameLine(l,change),false);
  const r=currentMemorySamples(samples,{...sampleOptions,file:fileMark(sampleOptions.file),lines:[change],plan:[clip(0)]});
  assert.equal(r.stale,1);
});
test('סקירת סימונים בלבד לא זקוקה לדגימות ואינה מציעה להחליף שם',()=>{
  const lines=[line(A,'דברים',0,true),line(B,'(מדברים יחד) אני רונית לוי',10)];
  const review=buildEvidenceReview(lines,{rows:[]},rows,[],null,{onlyOverlap:true});
  assert.equal(review.length,1);assert.equal(review[0].i,1);assert.equal(review[0].overlap,'marked');
  assert.deepEqual(review[0].options,[]);assert.equal(review[0].preferred,null);
  assert.equal(approvedChoices(review,[{i:1,target:A}]).length,0);
});
test('לא רומזים שהדובר הצפוי נמצא או הוחלף בפסקה מסומנת',()=>{
  const lines=[line('יו"ר','רונית, בבקשה',0,true),line(A,'(מדברים יחד) רגע',10,true),line(B,'תשובה',20,true)];
  const review=buildEvidenceReview(lines,{rows:[]},[...rows,{name:'יו"ר'}],[],null);
  assert.deepEqual(review.find(r=>r.i===1).turns,[]);
});
const rate=1000;
const signal=(f,on)=>Float32Array.from({length:2000},(_,i)=>on(i)?0.1*Math.sin(i*f):0);
test('הערוצים פעילים במקביל רק בחלק משותף',()=>{
  assert.deepEqual(possibleCoactivity([signal(0.1,i=>i<1200),signal(0.32,i=>i>=600)],rate),[{start:0.6,end:1.2}]);
});
test('רצף מתחלף ללא חפיפה אינו פעילות כפולה',()=>{
  assert.deepEqual(possibleCoactivity([signal(0.1,i=>i<1000),signal(0.32,i=>i>=1000)],rate),[]);
});
test('העתק, שארית חלשה, שקט או קטע קצר אינם ראיה לשני קולות',()=>{
  const x=signal(0.1,()=>true);
  for(const y of [x,Float32Array.from(x,v=>-v),Float32Array.from(signal(0.32,()=>true),v=>v*0.03),new Float32Array(2000),signal(0.32,i=>i<200)])
    assert.deepEqual(possibleCoactivity([x,y],rate),[]);
});
test('פלט פגום, שלושה מקורות או שיעור דגימה לא תקין אינם מסומנים',()=>{
  const x=signal(0.1,()=>true),y=signal(0.32,()=>true);
  y[50]=NaN;
  assert.deepEqual(possibleCoactivity([x,y],rate),[]);
  assert.deepEqual(possibleCoactivity([x,x,x],rate),[]);
  assert.deepEqual(possibleCoactivity([x,x.slice(1)],rate),[]);
  assert.deepEqual(possibleCoactivity([x,x],0),[]);
});

test('חלון של שתי מילים מוצג בעשיריות השנייה ולא נעלם בעיגול',()=>{
  assert.equal(activityTime(60.4),'1:00.4');
  assert.equal(activityTime(59.99),'1:00.0');
});
