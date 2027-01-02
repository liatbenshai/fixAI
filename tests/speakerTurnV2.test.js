import test from 'node:test';
import assert from 'node:assert/strict';
import {identities} from '../lib/speakerV2/identity.js';
import {contentEvidence} from '../lib/speakerV2/textEvidence.js';
import {turnNames} from '../lib/speakerV2/turnNames.js';
import {turnCue} from '../lib/speakerV2/turnCue.js';
import {independentTurnAnchor} from '../lib/speakerV2/turnAnchors.js';
import {buildTurnEvidence,withinTurnWindow} from '../lib/speakerV2/turnEvidence.js';
import {buildEvidenceReview} from '../lib/speakerV2/evidenceReview.js';
import {approvedChoices} from '../lib/speakerV2/reviewChoices.js';
const D='דני לוי',R='רונית כהן',C='יו"ר',I='יוסי ברק';
const roster=[{name:D},{name:R},{name:C,full:'אברהם ישראל, יו"ר'},{name:I}];
const line=(speaker,text,t,ver=false)=>({speaker,text,t,ver});
const verified=(speaker,text,t)=>line(speaker,text,t,true);
const cue=(text,t=10)=>verified(C,text,t);
const names=turnNames(identities(roster),roster);
const result=(rows=[])=>({rows});
const voice=(i,best)=>({i,best,referenceKind:'verified',status:'diff',clip:{quality:{usable:true}}});
function run(lines,rows=[],client=[],sheets=new Map()){
  const id=identities(roster,client);
  return buildTurnEvidence(lines,result(rows),id,roster,client,lines.map(l=>contentEvidence(l.text,id)),sheets);
}
const at=(e,i,kind)=>e.get(i)?.find(t=>t.kind===kind);
const pair='תודה, דני. רונית, בבקשה.';
test('המשפט שהמתמללת תיארה יוצר שני רמזים נפרדים לפי שם פרטי חד משמעי',()=>{
  const c=turnCue(pair,names);
  assert.equal(c.thanks.name,D);assert.equal(c.invite.name,R);
  assert.equal(turnCue('תודה רבה לדני רונית בבקשה',names).invite.name,R);
  assert.equal(turnCue('דני, תודה. בבקשה רונית.',names).invite.name,R);
});
test('נוסח מפורש של העברת רשות דיבור נתמך, גם בלי פיסוק',()=>{
  for(const t of ['רשות הדיבור לרונית','אני מעביר את רשות הדיבור לרונית','בבקשה, רונית','רונית בבקשה','רשות הדיבור עכשיו ל רונית'])
    assert.equal(turnCue(t,names).invite.name,R,t);
});
test('אזכור, ציטוט, שלילה או שאלה אינם מתן רשות דיבור קצרה ומפורשת',()=>{
  for(const t of ['הוא אמר תודה דני','"תודה, דני. רונית, בבקשה."','לא רונית בבקשה','רונית בבקשה אל תדברי','תודה רבה','האם רונית רוצה לדבר?','שמעתי את רונית בבקשה תסבירו לי'])
    assert.equal(turnCue(t,names),null,t);
});
test('שמות פרטיים כפולים, כולל משתתף שאינו ממופה בתמליל, אינם מזוהים',()=>{
  const id=identities(roster,[{name:'דני אחר'}]);
  const ns=turnNames(id,roster,[{name:'דני אחר'}]);
  assert.equal(turnCue('תודה דני',ns).thanks.name,null);
  assert.equal(turnCue('תודה דני לוי',ns).thanks.name,D);
});
test('לא מסתמכים על השם שכבר כתוב בפסקה לא מאומתת',()=>{
  assert.equal(independentTurnAnchor(line(R,'נכון',0),null,null),null);
  assert.equal(independentTurnAnchor(verified(R,'נכון',0),null,null).name,R);
  assert.equal(independentTurnAnchor(line(R,'נכון',0),voice(0,D),null).name,D);
});
test('מחלוקת בין קול לתוכן או לדף המקליט אינה ראיה עצמאית להפרעה',()=>{
  assert.equal(independentTurnAnchor(line(R,'נכון',0),voice(0,D),{name:R}),null);
  assert.equal(independentTurnAnchor(line(R,'נכון',0),voice(0,D),null,[{name:R}]),null);
  assert.equal(independentTurnAnchor(line(R,'נכון',0),null,null,[{name:D}]),null);
});
test('רצף רגיל: הדובר הקודם והדובר הבא נתמכים באימות עצמאי',()=>{
  const e=run([verified(D,'סיימתי',0),cue(pair),verified(R,'תודה רבה',20)]);
  assert.equal(at(e,0,'thanked').status,'supported');
  assert.equal(at(e,2,'invited').status,'supported');
  assert.equal(at(e,1,'invite-source').target,2);
});
test('דובר ביניים אינו הופך לרונית; ההזמנה נשארת פתוחה עד שהיא מדברת',()=>{
  const e=run([verified(D,'סיימתי',0),cue(pair),verified(I,'רק רגע',20),verified(R,'אני רוצה להגיב',30)]);
  const mid=at(e,2,'invited');
  assert.equal(mid.status,'intervening');assert.equal(mid.actual,I);assert.equal(mid.suggestible,false);
  assert.equal(at(e,3,'invited').status,'supported');
  assert.equal(at(e,1,'invite-source').intervening,1);
});
test('התפרצות לפני התודה: אין לייחס את התודה למקטע האחרון אם זוהה בו אדם אחר',()=>{
  const e=run([verified(D,'סיימתי',0),verified(I,'רגע אחד',5),cue(pair),verified(R,'אני',20)]);
  assert.equal(at(e,0,'thanked').status,'supported');
  assert.equal(at(e,1,'thanked'),undefined);
  assert.equal(at(e,2,'thanks-source').target,0);
});
test('דיבור ביניים על בסיס קול חזק מסומן גם בלי אימות ידני של אותו מקטע',()=>{
  const e=run([cue('רונית, בבקשה',0),line(R,'רגע',10),line(I,'אני רוצה להוסיף',20)],[voice(1,I),voice(2,R)]);
  assert.equal(at(e,1,'invited').actual,I);
  assert.equal(at(e,1,'invited').status,'intervening');
  assert.equal(at(e,2,'invited').status,'supported');
});
test('אם לא ברור מי דיבר, אין הכרעה ולא נעילה על השם הצפוי',()=>{
  const e=run([cue('רונית, בבקשה',0),line(I,'אני לא בטוח',10)]);
  assert.equal(at(e,1,'invited').status,'possible');
  assert.equal(at(e,1,'invited').suggestible,true);
  assert.equal(at(e,0,'invite-source').status,'unresolved');
});
test('אם המוזמנת מזוהה בהמשך, מקטע קודם לא מזוהה אינו נזקף בדיעבד לזכותה',()=>{
  const e=run([cue('רונית, בבקשה',0),line(R,'רגע אחד',10),verified(R,'אני ממשיכה',20)]);
  assert.equal(at(e,1,'invited').status,'unconfirmed-before-target');
  assert.equal(at(e,1,'invited').suggestible,false);
  assert.equal(at(e,2,'invited').status,'supported');
});
test('תודה לדובר ביניים אינה מבטלת את ההזמנה הקודמת',()=>{
  const e=run([cue('רונית בבקשה',0),verified(I,'רק משפט',10),cue('תודה, יוסי',20),verified(R,'אני רוצה לדבר',30)]);
  assert.equal(at(e,3,'invited').status,'supported');
});
test('הזמנה מפורשת חדשה סוגרת את הציפייה הקודמת',()=>{
  const e=run([cue('רונית בבקשה',0),verified(I,'רגע',10),cue('דני בבקשה',20),verified(D,'כן',30)]);
  assert.equal(at(e,0,'invite-source').status,'superseded');
  assert.equal(at(e,3,'invited').name,D);
});
test('חלון בדיקה מוגבל בזמן וגם במספר פסקאות',()=>{
  const l=[cue('רונית בבקשה',0),verified(I,'רגע',121),verified(R,'כן',122)];
  assert.equal(withinTurnWindow(l,0,1),false);
  assert.equal(at(run(l),2,'invited'),undefined);
  const many=[cue('רונית בבקשה',0),...Array.from({length:6},(_,i)=>verified(I,'רגע',i+1)),verified(R,'כן',8)];
  assert.equal(at(run(many),7,'invited'),undefined);
  assert.equal(at(run(many),0,'invite-source').status,'expired');
});
test('אין גלגול רמז מעבר לחותמות זמן חסרות, כפולות או מתהפכות',()=>{
  for(const t of [null,0,-1]){
    const l=[cue('רונית בבקשה',0),line(I,'רגע',t),verified(R,'כן',20)];
    assert.equal(at(run(l),2,'invited'),undefined);
  }
});
test('פנייה לשמו של הדובר עצמו אינה מפיצה רמזי זהות',()=>{
  const e=run([verified(R,'רונית בבקשה',0),line(I,'רגע',10)]);
  assert.equal(at(e,0,'invite-source').status,'self-address');
  assert.equal(at(e,1,'invited'),undefined);
});
test('רמז רצף לבדו יוצר אפשרות ידנית אך לא הצעת ברירת מחדל או אימות',()=>{
  const lines=[cue('רונית בבקשה',0),line(I,'כן',10)];
  const review=buildEvidenceReview(lines,result(),roster,[],null);
  const r=review.find(x=>x.i===1);
  assert.ok(r.options.includes(R));assert.equal(r.preferred,null);assert.equal(r.verified,false);
  assert.equal(approvedChoices(review,[]).length,0);
  assert.equal(approvedChoices(review,[{i:1,target:R}]).length,1);
});
test('רמז הרצף אינו דורס התאמה קולית חזקה לדובר אחר',()=>{
  const lines=[cue('רונית בבקשה',0),line(R,'רק רגע',10)];
  const review=buildEvidenceReview(lines,result([voice(1,I)]),roster,[],null);
  const r=review.find(x=>x.i===1);
  assert.equal(r.preferred,I);assert.equal(r.turns[0].status,'intervening');
  assert.equal(r.turns[0].suggestible,false);
});
test('גם ראיית רצף סותרת אינה מאפשרת שינוי פסקה מאומתת',()=>{
  const lines=[cue('רונית בבקשה',0),verified(I,'רק רגע',10)];
  const review=buildEvidenceReview(lines,result(),roster,[],null);
  const r=review.find(x=>x.i===1);assert.equal(r.verified,true);
  assert.deepEqual(r.options,[]);assert.equal(approvedChoices(review,[{i:1,target:R}]).length,0);
});
test('בתוצאה שמוצגת לטווח מסוים רמז מבחוץ נשמר רק כהקשר, לא כשינוי מחוץ לטווח',()=>{
  const lines=[cue('רונית בבקשה',0),line(I,'כן',10),line(D,'רגע',20)];
  const review=buildEvidenceReview(lines,result(),roster,[],null,{from:10,to:20});
  assert.deepEqual(review.map(r=>r.i),[1]);
  assert.equal(review[0].turns[0].from,0);
});
