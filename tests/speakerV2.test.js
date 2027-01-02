import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyVoiceV2} from '../lib/speakerV2/classify.js';
import {planVoiceV2} from '../lib/speakerV2/segments.js';
import {canApplyProposal,sameVerifiedSnapshot,sameLine} from '../lib/speakerV2/reviewGuard.js';
import {groupUnknowns} from '../lib/speakerV2/unknowns.js';
import {VOICE_POLICY} from '../lib/speakerV2/policy.js';
import {unit} from '../lib/speakerV2/vectors.js';

const A=[1,0,0],B=[0,1,0],C=[0,0,1],D=[-1,0,0];
const line=(speaker,ver=false,extra={})=>({speaker,ver,text:'אני, אני אומרת, אה, בהחלט.',...extra});
function run(lines,embs,used=[],clips){
  const items=lines.map((_,i)=>({i,a:i*10,b:i*10+(clips?.[i]??5),d:10}));
  return classifyVoiceV2(lines,items,embs,used);
}
const row=(r,i)=>r.rows.find(x=>x.i===i);

test('אימות מפורש בלבד יוצר פרופיל, לא שיוך ידני ולא ערך אמת לא בוליאני',()=>{
  const r=run([line('יושבת ראש',true),line('יועץ משפטי',false,{man:true}),line('מנהל אגף','1')],[A,B,C]);
  assert.equal(r.profileCount,1);
  assert.equal(row(r,0).status,'ver');
  assert.equal(row(r,1).status,'unsure');
  assert.equal(row(r,2).status,'unsure');
});
test('התאמה חזקה לדובר מאומת מציעה תיקון עם דגימת השוואה, בלי לשנות טקסט',()=>{
  const lines=[line('יושבת ראש',true),line('יועץ משפטי',true),line('יועץ משפטי')];
  const snapshot=structuredClone(lines);
  const r=run(lines,[A,B,A]);
  assert.equal(row(r,2).best,'יושבת ראש');
  assert.equal(row(r,2).status,'diff');
  assert.equal(row(r,2).reference.i,0);
  assert.equal(row(r,2).referenceKind,'verified');
  assert.deepEqual(lines,snapshot);
});
test('מרווח גדול לא מספיק כשאין התאמה מוחלטת',()=>{
  const r=run([line('א',true),line('ב',true),line('ב')],[A,B,[0.4,-0.6,0.7]]);
  assert.equal(row(r,2).status,'unsure');
});
test('שני קולות דומים אינם הופכים לבחירה כפויה',()=>{
  const r=run([line('א',true),line('ב',true),line('ב')],[A,[0.98,0.2,0],[1,0.08,0]]);
  assert.equal(row(r,2).status,'unsure');
});
test('קול שונה שחוזר פעמיים מקבל קבוצה אחת זמנית, ללא התנגשות עם משתתף קיים',()=>{
  const r=run([line('א',true),line('ב',true),line('א'),line('ב'),line('ב')],[A,B,C,[0,0.05,1],D],['דובר לא מזוהה 1']);
  assert.equal(row(r,2).best,'דובר לא מזוהה 2');
  assert.equal(row(r,3).best,row(r,2).best);
  assert.equal(row(r,2).reference.i,3);
  assert.equal(row(r,3).referenceKind,'cluster');
  assert.equal(row(r,4).status,'unsure');
});
test('שתי קבוצות קול לא מזוהות נפרדות באותה בדיקה',()=>{
  const r=run([line('א',true),line('א'),line('א'),line('א'),line('א')],[A,B,B,C,C]);
  assert.equal(row(r,1).best,row(r,2).best);
  assert.equal(row(r,3).best,row(r,4).best);
  assert.notEqual(row(r,1).best,row(r,3).best);
});
test('לא משנים אוטומטית קבוצה זמנית מריצה קודמת',()=>{
  const r=run([line('א',true),line('דובר לא מזוהה 1'),line('א')],[A,C,C]);
  assert.equal(row(r,1).status,'unsure');
  assert.equal(row(r,2).status,'unsure');
});
test('ללא פרופיל קולי מאומת לא מוצע זיהוי',()=>{
  const r=run([line('א'),line('ב')],[A,A]);
  assert.equal(r.profileCount,0);
  assert.ok(r.rows.every(x=>x.status==='unsure'));
});
test('אימותים סותרים נשארים מאומתים ומונעים הצעות עד בדיקה',()=>{
  const r=run([line('א',true),line('א',true),line('ב',true),line('א')],[A,B,C,C]);
  assert.equal(r.conflicts[0].name,'א');
  assert.equal(r.conflicts[0].items.length,2);
  assert.equal(row(r,0).status,'ver');
  assert.equal(row(r,1).status,'ver');
  assert.equal(row(r,3).status,'unsure');
});
test('דגימות קצרות, לא מספריות, במידות שונות או אפס אינן ראיה',()=>{
  const r=run([line('א',true),line('ב'),line('ב'),line('ב'),line('ב'),line('ב')],[A,A,[NaN,0,0],[1,0],[0,0,0],A],[],[5,2,5,5,5,5]);
  assert.equal(r.rows.length,2);
  assert.equal(row(r,5).best,'א');
  assert.equal(r.invalid,4);
  assert.equal(unit([Infinity,0],2),null);
});
test('אין להחליט על בסיס מידת וקטור דו-משמעית',()=>{
  const r=run([line('א',true),line('ב')],[A,[1,0]]);
  assert.equal(r.profileCount,0);
  assert.equal(r.rows.length,0);
});
test('קיבוץ לא מחבר שרשרת דמיון כשקצותיה שונים',()=>{
  const samples=[0,0.5,1].map((x,i)=>({it:{i},line:line('א'),v:[Math.cos(x),Math.sin(x)]}));
  const p=groupUnknowns(samples,[],VOICE_POLICY);
  assert.deepEqual(p.map(x=>x.i),[0,1]);
});
test('לא נדרס אימות שנוסף לאחר ההרצה או אימות שהיה קיים',()=>{
  const a=line('א',false,{t:10});
  assert.equal(canApplyProposal(a,{...a,ver:true}),false);
  assert.equal(canApplyProposal({...a,ver:true},{...a,ver:true}),false);
  assert.equal(sameVerifiedSnapshot([a],[{...a,ver:true}]),false);
});
test('שינוי הטקסט, הזמן, השם או ההחלטה הידנית מבטל הצעה ישנה',()=>{
  const a=line('א',false,{t:10,man:false,chk:false});
  for(const patch of [{text:'טקסט שונה'},{t:11},{speaker:'ב'},{man:true},{chk:true}])
    assert.equal(canApplyProposal(a,{...a,...patch}),false);
  assert.equal(canApplyProposal(a,{...a}),true);
  assert.equal(sameLine(a,null),false);
});
test('שינוי או ביטול אימות של דגימת ייחוס מבטל את הבדיקה',()=>{
  const a=line('א',true,{t:0}),b=line('ב',false,{t:10});
  assert.equal(sameVerifiedSnapshot([a,b],[{...a,ver:false},b]),false);
  assert.equal(sameVerifiedSnapshot([a,b],[{...a,text:'שונה'},b]),false);
  assert.equal(sameVerifiedSnapshot([a,b],[a,b]),true);
});
test('תכנון שמרני: חותמות כפולות, ללא זמן, או בסדר שגוי אינן ראיה',()=>{
  const l=t=>line('א',false,{t});
  assert.deepEqual(planVoiceV2([l(0),l(10),l(10),l(20)],30).map(x=>x.i),[3]);
  assert.deepEqual(planVoiceV2([l(0),l(null),l(20)],30).map(x=>x.i),[2]);
  assert.deepEqual(planVoiceV2([l(10),l(0)],30),[]);
  assert.deepEqual(planVoiceV2([l(0),l(2)],null),[]);
  assert.equal(planVoiceV2([l(0)],20)[0].b-planVoiceV2([l(0)],20)[0].a,8);
});
