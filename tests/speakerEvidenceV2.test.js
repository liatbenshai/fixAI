import test from 'node:test';
import assert from 'node:assert/strict';
import {identities} from '../lib/speakerV2/identity.js';
import {contentEvidence} from '../lib/speakerV2/textEvidence.js';
import {sheetEvidence} from '../lib/speakerV2/sheetEvidence.js';
import {classifyVoiceV2} from '../lib/speakerV2/classify.js';
import {buildEvidenceReview} from '../lib/speakerV2/evidenceReview.js';
import {approvedChoices} from '../lib/speakerV2/reviewChoices.js';
import {clipQuality} from '../lib/speakerV2/audioQuality.js';

const roster=[{name:'יו"ר'},{name:'יועץ משפטי'},{name:'מנהלת אגף'}];
const client=[{name:'משה לוי',role:'יו"ר'},{name:'דוד כהן',role:'יועץ משפטי'},{name:'נועה לוי',role:'מנהלת אגף'}];
const [A,B,C]=roster.map(p=>p.name);
const a=[1,0,0],b=[0,1,0],c=[0,0,1];
const l=(speaker,text,ver=false,t=0)=>({speaker,text,ver,t});
function scenario(text,voice,sheetName,quality,verified=false){
  const lines=[l(A,'פתחתי את הישיבה',true,0),l(B,'נציג את הסעיף',true,10),l(C,'יש לנו תקציב',true,20),l(B,text,verified,30)];
  const items=lines.map((_,i)=>({i,a:i*10,b:i*10+5,...(i===3&&quality?{quality}:{})}));
  const sheet=sheetName?{rows:[{name:sheetName,words:text}]}:null;
  const result=classifyVoiceV2(lines,items,[a,b,c,voice],roster.map(p=>p.name));
  const review=buildEvidenceReview(lines,result,roster,client,sheet,{from:30,to:40,items});
  return {review,result,lines};
}

test('שם או תפקיד מקושרים לתווית הקיימת ללא התאמת תת-מחרוזת',()=>{
  const id=identities(roster,client);
  assert.equal(id.resolve('משה לוי'),A);
  assert.equal(id.resolveRole('מנהלת אגף'),C);
  assert.equal(id.resolve('לוי'),null);
});
test('תפקיד או תווית משותפים לשני אנשים אינם זיהוי חד משמעי',()=>{
  const id=identities([{name:'יועץ משפטי'}],[{name:'דוד',role:'יועץ משפטי'},{name:'רוני',role:'יועץ משפטי'}]);
  assert.equal(id.resolveRole('יועץ משפטי'),null);
  assert.equal(id.resolve('יועץ משפטי'),null);
});
test('הזדהות מפורשת מזוהה, אזכור במילים אחרות או ציטוט אינו ראיה',()=>{
  const id=identities(roster,client);
  assert.equal(contentEvidence('שמי משה לוי ואני פותח את הישיבה.',id).name,A);
  assert.equal(contentEvidence('אני מנהלת אגף ואציג את הנתונים.',id).name,C);
  for(const t of ['אני מסכים עם מנהלת אגף.','״שמי משה לוי״, כך הוא אמר.','היועץ המשפטי אמר ששמי דוד כהן','שמי משה לויוביץ'])
    assert.equal(contentEvidence(t,id),null);
});
test('שם מפורש לא משמש לשכתוב תוכן',()=>{
  const {lines}=scenario('שמי משה לוי, אה, אני אני חוזר.',a,'נועה לוי');
  assert.equal(lines[3].text,'שמי משה לוי, אה, אני אני חוזר.');
});
test('דף מקליט: התאמה יחידה, מילים קצרות וחזרות לא מכריעות',()=>{
  const id=identities(roster,client);
  const lines=[l(A,'אני רוצה לפתוח את הישיבה עכשיו'),l(B,'אני רוצה לפתוח את הישיבה עכשיו'),l(C,'נציג בפניכם את תוכנית העבודה החדשה')];
  const sheet={rows:[{name:'משה לוי',words:'אני רוצה לפתוח את הישיבה עכשיו'},{name:'דוד כהן',words:'תודה רבה'},{name:'נועה לוי',words:'נציג בפניכם את תוכנית העבודה',sure:false}]};
  const r=sheetEvidence(lines,sheet,id);
  assert.equal(r.has(0),false);
  assert.equal(r.has(1),false);
  assert.equal(r.get(2)[0].name,C);
  assert.equal(r.get(2)[0].recorderUnsure,true);
});
test('קול חזק גובר בהמלצה, סתירה מול תוכן ודף מוצגת בנפרד',()=>{
  const {review}=scenario('שמי נועה לוי ואני מציגה נתונים',a,'דוד כהן');
  const r=review[0];
  assert.equal(r.preferred,A);
  assert.equal(r.conflict,true);
  assert.deepEqual(r.external.map(e=>[e.source,e.name]),[['content',C],['sheet',B]]);
  assert.equal(r.voices[0].reference.i,0);
  assert.ok(r.options.includes(C));
  assert.equal(approvedChoices(review,[]).length,0);
});
test('אם הקולות דומים, תוכן מפורש יכול להוביל בלי להעלים את שתי דגימות הקול',()=>{
  const {review}=scenario('שמי משה לוי ואני מדבר כרגע',[0.73,0.68,0],null);
  const r=review[0];
  assert.equal(r.ambiguous,true);
  assert.equal(r.strongVoice,null);
  assert.equal(r.preferred,A);
  assert.deepEqual(r.voices.slice(0,2).map(v=>v.name),[A,B]);
});
test('קול חלש ותוכן ודף סותרים: אין המלצת ברירת מחדל',()=>{
  const {review}=scenario('שמי נועה לוי אני מציגה את התקציב',[0.3,0.3,-0.9],'משה לוי');
  const r=review[0];
  assert.equal(r.preferred,null);
  assert.equal(r.conflict,true);
  assert.ok(r.options.includes(A)&&r.options.includes(C));
});
test('גם אם הקול תומך בשיוך הקיים, סתירה מול התוכן אינה מוסתרת',()=>{
  const {review}=scenario('שמי נועה לוי ואני מציגה נתונים',b,null);
  assert.equal(review[0].strongVoice,B);
  assert.equal(review[0].conflict,true);
  assert.equal(review[0].preferred,null);
});
test('אימות מפורש קודם נשמר גם בסתירה; אפשר להאזין אך לא לשנות באישור הרגיל',()=>{
  const {review}=scenario('שמי נועה לוי ואני מציגה נתונים',a,null,undefined,true);
  assert.equal(review[0].verified,true);
  assert.equal(review[0].conflict,true);
  assert.deepEqual(review[0].options,[]);
  assert.equal(approvedChoices(review,[{i:3,target:C}]).length,0);
});
test('אות חלש או מרווה לא משמש בסיס לזיהוי קולי או לקבוצה לא מזוהה',()=>{
  assert.equal(clipQuality(new Float32Array(100).fill(0.001),0,1,0,100).usable,false);
  assert.equal(clipQuality(new Float32Array(100).fill(1),0,1,0,100).usable,false);
  assert.equal(clipQuality(new Float32Array(100).fill(0.1),0,1,0,100).usable,true);
  const {review,result}=scenario('שמי משה לוי ואני מדבר כרגע',a,null,{usable:false,reason:'עוצמת שמע נמוכה מאוד'});
  assert.equal(result.rows[3].status,'unsure');
  assert.equal(review[0].strongVoice,null);
  assert.equal(review[0].preferred,A);
});
test('דגימה לא שימושית אינה יוצרת אפילו פרופיל מאומת',()=>{
  const lines=[l(A,'בדיקה',true,0),l(B,'בדיקה',false,10)];
  const r=classifyVoiceV2(lines,[{i:0,a:0,b:5,quality:{usable:false}},{i:1,a:10,b:15}],[a,a]);
  assert.equal(r.profileCount,0);
  assert.equal(r.rows[1].status,'unsure');
});
test('אישור מאפשר חלופה מפורשת בלבד ולא אדם זר או העברה כפולה',()=>{
  const {review}=scenario('שמי נועה לוי ואני מציגה נתונים',a,'דוד כהן');
  assert.equal(approvedChoices(review,[{i:3,target:'אדם זר'}]).length,0);
  const chosen=approvedChoices(review,[{i:3,target:C},{i:3,target:A}]);
  assert.equal(chosen.length,1);
  assert.equal(chosen[0].best,C);
});
test('בדיקת הראיות מוגבלת לטווח שנבחר',()=>{
  const lines=[l(B,'שמי משה לוי',false,0),l(B,'שמי משה לוי',false,10)];
  const r=buildEvidenceReview(lines,{rows:[]},roster,client,null,{from:10,to:20});
  assert.deepEqual(r.map(x=>x.i),[1]);
});
test('ראיה מדף מקליט ששמו לא ידוע מוצגת אך לא ממציאה משתתף',()=>{
  const {review}=scenario('אני רוצה לדבר על הצעת התקציב',a,'דובר אחר');
  assert.equal(review[0].conflict,true);
  assert.equal(review[0].external[0].name,null);
  assert.ok(!review[0].options.includes('דובר אחר'));
});

test('התוכן יכול להוביל גם כשקול חלש מעדיף אדם אחר, תוך הצפת הסתירה',()=>{
  const {review}=scenario('שמי נועה לוי ואני מציגה את התקציב',[0.70,-0.5,-0.5],null);
  assert.equal(review[0].weakVoiceConflict,true);
  assert.equal(review[0].conflict,true);
  assert.equal(review[0].preferred,C);
});
