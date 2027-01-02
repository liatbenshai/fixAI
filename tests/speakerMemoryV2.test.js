import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryIdentities,personalName,clientScope} from '../lib/speakerV2/memoryIdentity.js';
import {embeddingKey,hasModelVersion,enrollmentCandidates,mergeSamples,currentMemorySamples,fileMark,sampleId,validSample} from '../lib/speakerV2/memorySamples.js';
import {memoryProfiles,attachMemoryEvidence} from '../lib/speakerV2/memoryEvidence.js';
import {classifyVoiceV2} from '../lib/speakerV2/classify.js';
import {buildEvidenceReview} from '../lib/speakerV2/evidenceReview.js';
import {approvedChoices} from '../lib/speakerV2/reviewChoices.js';
const scope='client-a',other='client-b',model=embeddingKey({model:'test',model_version:'1'});
const roster=[{name:'עו"ד מ. לוי',full:'עו"ד משה לוי, יועץ משפטי'},{name:'יו"ר',full:'נועה כהן, יו"ר'}];
const ids=memoryIdentities(roster),[A,B]=roster.map(x=>x.name);
const a=[1,0,0],b=[0,1,0],c=[0,0,1];
const f=(name='ישיבה.mp3',lastModified=1)=>({name,size:10000,lastModified});
const old1=f('מקור1.mp3',1),old2=f('מקור2.mp3',2),now=f('הקלטה חדשה.mp3',3);
const line=(speaker,text,ver=false,t=0)=>({speaker,text,ver,t,chk:false});
const sample=(identity=ids[0],v=a,file=old1,patch={})=>({scope,identity:identity.key,person:identity.name,workId:'old-'+file.name,workTitle:'ישיבה קודמת',file:fileMark(file),a:0,b:5,model,v,...patch});
const clip=(i,from=i*10)=>({i,a:from,b:from+5,quality:{usable:true}});
function scenario(samples,voice=a,opts={}){
  const lines=opts.lines||[line(B,'אני רוצה להציג את הדברים',false,0)];
  const items=lines.map((_,i)=>clip(i));
  const embs=opts.embs||[voice];
  const result=classifyVoiceV2(lines,items,embs,roster.map(r=>r.name));
  const report=attachMemoryEvidence(result,lines,items,embs,{samples,scope,identities:ids,model:opts.model||model,file:fileMark(opts.file||now)});
  return {lines,result,report,review:buildEvidenceReview(lines,result,roster,[],null,{items})};
}

test('תיקיות מבודדות לפי מזהה קבוע, לא לפי שם או תפקיד',()=>{
  assert.equal(clientScope({id:scope,name:'אותו שם'}),scope);
  assert.equal(clientScope({name:'אותו שם'}),null);
  assert.equal(memoryProfiles([sample(ids[0],a,old1,{scope:other})],scope,ids,model,3).profiles.length,0);
});
test('שינויי תואר ותפקיד אינם משנים את הזהות האישית; שם חלקי ותפקיד בלבד אינם זהות',()=>{
  assert.equal(personalName('עו"ד משה לוי, יועץ משפטי').key,personalName('מר משה לוי, מנכ"ל').key);
  for(const n of ['יו"ר','יועץ משפטי','מ. לוי','דובר 1','אבא'])assert.equal(personalName(n),null);
  assert.equal(memoryIdentities([{name:'דובר 1'},{name:'יו"ר'}]).length,0);
});
test('ניתן למפות תווית תפקיד לשם מלא רק כשהמטא-דאטה חד משמעי',()=>{
  assert.deepEqual(memoryIdentities([{name:'יו"ר'}],[{name:'נועה כהן',role:'יו"ר'}]).map(i=>i.name),['נועה כהן']);
  assert.equal(memoryIdentities([{name:'יו"ר'}],[{name:'נועה כהן',role:'יו"ר'},{name:'משה לוי',role:'יו"ר'}]).length,0);
});
test('שתי תוויות לאותו שם מלא לא נלמדות כפרופילים נפרדים',()=>{
  assert.equal(memoryIdentities([{name:'א',full:'משה לוי'},{name:'ב',full:'משה לוי'}]).length,0);
});
test('רק דגימה איכותית ואימות מפורש כשירים לשמירה, ולא הצעה שאושרה',()=>{
  const lines=[line(A,'כן',true),line(A,'כן',false,10),line(B,'כן',true,20),{...line(A,'כן',true,30),chk:true}];
  const items=lines.map((_,i)=>clip(i));items[2].quality.usable=false;
  const got=enrollmentCandidates({lines,items,embs:[a,a,b,a],identities:ids,workId:'w',workTitle:'ישיבה',file:now,scope,model});
  assert.equal(got.length,1);assert.equal(got[0].person,'משה לוי');
  assert.equal('text' in got[0],false);assert.equal('audio' in got[0],false);
  assert.equal(validSample(got[0],scope),true);
});
test('דגימות מאומתות סותרות או ללא לקוח אינן נרשמות',()=>{
  const opts={lines:[line(A,'כן',true)],items:[clip(0)],embs:[a],identities:ids,workId:'w',file:now,scope,model};
  assert.equal(enrollmentCandidates({...opts,scope:null}).length,0);
  assert.equal(enrollmentCandidates({...opts,conflicts:[{name:A}]}).length,0);
});
test('הרצה חוזרת או חפיפה באותו קובץ אינן מגדילות מלאכותית את מספר הדגימות',()=>{
  const s=sample();
  const r=mergeSamples([s],[{...s,workId:'other-work',a:1,b:6}],scope);
  assert.equal(r.samples.length,1);assert.equal(r.duplicates,1);
  assert.equal(sampleId(s),sampleId({...s,v:b}));
});
test('אין לרשום מקטע שכבר שויך לאדם אחר בלי למחוק את הדגימה הישנה',()=>{
  const s=sample();
  const r=mergeSamples([s],[{...s,identity:ids[1].key,person:ids[1].name}],scope);
  assert.equal(r.rejected,1);assert.equal(r.samples[0].identity,s.identity);
});
test('דגימה מתיקייה אחרת או וקטור פגום נדחים גם בעת מיזוג',()=>{
  const r=mergeSamples([], [sample(ids[0],a,old1,{scope:other}),sample(ids[0],[NaN,0,0])],scope);
  assert.equal(r.saved,0);assert.equal(r.rejected,2);
});
test('אין ערבוב בין גרסאות מודל או מידות וקטור שונות',()=>{
  assert.equal(memoryProfiles([sample(ids[0],a,old1,{model:'different'}),sample(ids[0],[1,0])],scope,ids,model,3).profiles.length,0);
  assert.equal(hasModelVersion(embeddingKey({emb:[]})),false);
  assert.equal(hasModelVersion(model),true);
});
test('זיכרון סותר לא משמש לפרופיל ומוצג לבדיקה',()=>{
  const r=memoryProfiles([sample(ids[0],a,old1),sample(ids[0],b,old2)],scope,ids,model,3);
  assert.equal(r.profiles.length,0);assert.equal(r.conflicts[0].name,A);
});
test('דובר שאינו רשום כמשתתף בעבודה הנוכחית לא מוצע',()=>{
  assert.equal(memoryProfiles([sample(ids[0],a)],scope,[ids[1]],model,3).profiles.length,0);
});
test('שתי הקלטות קודמות תואמות מאפשרות הצעה גם בלי אימות בהקלטה החדשה',()=>{
  const {review,result}=scenario([sample(ids[0],a,old1),sample(ids[0],a,old2)]);
  assert.equal(result.profileCount,0);assert.equal(review[0].preferred,A);
  assert.equal(review[0].memoryPreferred,A);assert.equal(review[0].history[0].recordings,2);
  assert.equal('v' in review[0].history[0].reference,false);
  assert.equal(approvedChoices(review,[]).length,0);
  assert.equal(approvedChoices(review,[{i:0,target:A}]).length,1);
});
test('דגימה אחת או שתי דגימות מהקלטה היסטורית יחידה הן רמז בלבד',()=>{
  const {review}=scenario([sample(ids[0],a,old1),sample(ids[0],a,old1,{a:10,b:15})]);
  assert.equal(review[0].preferred,null);assert.equal(review[0].history[0].count,2);
  assert.ok(review[0].options.includes(A));
});
test('דגימות משני טווחים באותה הקלטה נוכחית יכולות לתמוך בהצעה',()=>{
  const {review}=scenario([sample(ids[0],a,now,{a:10,b:15}),sample(ids[0],a,now,{a:20,b:25})]);
  assert.equal(review[0].preferred,A);
});
test('גרסת מודל חסרה משאירה זיכרון כרמז בלבד',()=>{
  const m=embeddingKey({});
  const {review,report}=scenario([sample(ids[0],a,old1,{model:m}),sample(ids[0],a,old2,{model:m})],a,{model:m});
  assert.equal(report.versionKnown,false);assert.equal(review[0].preferred,null);
  assert.ok(review[0].options.includes(A));
});
test('מקטע אינו מושווה לעצמו אפילו אם יובא תחת מספר עבודה אחר',()=>{
  const {result}=scenario([sample(ids[0],a,now,{workId:'old-other'})]);
  assert.equal(result.rows[0].history,undefined);
});
test('קולות היסטוריים דומים משאירים שתי ראיות וללא הכרעה',()=>{
  const list=[sample(ids[0],a,old1),sample(ids[0],a,old2),sample(ids[1],[0.99,0.1,0],old1,{a:20,b:25}),sample(ids[1],[0.99,0.1,0],old2,{a:20,b:25})];
  const {review}=scenario(list);
  assert.equal(review[0].preferred,null);assert.equal(review[0].history.length,2);
});
test('קול מאומת בהקלטה הנוכחית מקבל עדיפות על זיכרון סותר',()=>{
  const lines=[line(A,'מאומת',true,0),line(B,'משפט חדש',false,10)];
  const {review}=scenario([sample(ids[1],a,old1),sample(ids[1],a,old2)],a,{lines,embs:[a,a]});
  const r=review.find(r=>r.i===1);
  assert.equal(r.strongVoice,A);assert.equal(r.history[0].name,B);assert.equal(r.conflict,true);
  assert.equal(r.preferred,A);
});
test('זיכרון סותר של פסקה מאומתת לא יכול לדרוס את האימות',()=>{
  const {review}=scenario([sample(ids[0],a,old1),sample(ids[0],a,old2)],a,{lines:[line(B,'מאומת',true)]});
  assert.equal(review[0].verified,true);assert.equal(review[0].historyConflict,true);
  assert.equal(approvedChoices(review,[{i:0,target:A}]).length,0);
});
test('כשמקור הדגימה נפתח ונמצא שאימות בוטל, הדגימה מוחרגת בלי לשנות את התמליל',()=>{
  const s=sample(ids[0],a,now,{workId:'current'});
  const args={workId:'current',file:fileMark(now),lines:[line(A,'נבדק',true)],plan:[clip(0)],identities:ids};
  assert.equal(currentMemorySamples([s],args).samples.length,1);
  assert.equal(currentMemorySamples([s],{...args,lines:[line(A,'נבדק',false)]}).stale,1);
  assert.equal(currentMemorySamples([s],{...args,file:fileMark(old1)}).stale,1);
  assert.equal(currentMemorySamples([s],{...args,workId:'other-job'}).samples.length,1);
});
test('הצעה על בסיס זיכרון אינה גוברת אוטומטית על תוכן מפורש סותר',()=>{
  const {review}=scenario([sample(ids[0],a,old1),sample(ids[0],a,old2)],a,{lines:[line(B,'שמי נועה כהן ואני מציגה נתונים')]});
  assert.equal(review[0].conflict,true);assert.equal(review[0].preferred,null);
});
