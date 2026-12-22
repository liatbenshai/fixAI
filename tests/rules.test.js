// כללי המספרים, השעות והתאריכים, מכל מה שליאת ביקשה. כל שינוי בכללים צריך להשאיר את כולם עוברים.
// הרצה: npm test
import test from 'node:test';
import assert from 'node:assert';
import {runPipeline,stripAll,bigWord,mixDotted} from '../lib/engine.js';
import {convertText,convertBefore,numStylesOf,refWordOf,cleanLearnedAfter} from '../lib/numbers.js';
import {prePassOf} from '../lib/typing.js';

// תמליל AI: אותה דרך כמו בהעלאה (מעבר מקדים ואז המנוע)
const ai=s=>{
  const r1=convertText('Speaker 1: (0:03) : '+s,prePassOf({}));
  return stripAll(runPipeline(r1,{opts:{},params:{},year:'2026',speakerMap:{'Speaker 1':'אלי'},genderMap:{}}).lines[0].content);
};
// הקלדה: המצב בסוף רצף (כשהסמן עוזב או אחרי סימן פיסוק)
const typed=s=>{
  const r=convertBefore(s,true,{threshold:11,times:true,dates:true,styles:numStylesOf({})});
  return r?s.slice(0,r.start)+r.text+s.slice(r.end):s;
};

const AI=[
["נפגשים ב-18:00 וחצי","נפגשים ב-18:30."],
["בשעה 18:00 וחצי עשרה אנשים","בשעה 18:30 עשרה אנשים."],
["ב-18:00 ועשרים","ב-18:20."],
["ב-6 וחצי","ב-6:30."],
["שש ורבע","06:15."],
["חמש ועשרים","05:20."],
["שלוש וארבעים","03:40."],
["שבע וחמישה","07:05."],
["עשרים וחמש לשמונה","07:35."],
["שתים עשרה וחצי","12:30."],
["הגענו בחמש ועשרים","הגענו ב-05:20."],
["רבע לשש","05:45."],
["עשרים לשמונה","07:40."],
["רבע לאחת","12:45."],
["בשעה רבע לשש","בשעה 05:45."],
["בן שלוש וחצי","בן 3.5."],
["היינו שלוש וחצי שעות","היינו 3.5 שעות."],
["קנינו שלושה וחצי קילו","קנינו 3.5 קילו."],
["שעתיים וחצי","2.5 שעות."],
["שלוש וחצי אחוז","3.5%."],
["יומיים ורבע","2.25 ימים."],
["שני מיליון","2 מיליון."],
["ארבעה מיליארד","4 מיליארד."],
["6 וחצי","6:30."],
["היו 3 וחצי שעות","היו 3.5 שעות."],
["הוא בן 36 וחצי","הוא בן 36.5."],
["עשרים לשמונה אנשים","20 לשמונה אנשים."],
["שלוש וחצי מיליון","3.5 מיליון."],
["בן 36 וחצי","בן 36.5."],
["לפני מאה וחמישים שנה","לפני 150 שנה."],
["בשעה שש ועשרה נפגשנו","בשעה 06:10 נפגשנו."],
["בשעה שמונה עשרה ועשר דקות","בשעה 18:10."],
["בשתיים עשרה וחצי","ב-12:30."],
["בשעה שבע עשרים","בשעה 07:20."],
["כן כן כן, זה נכון","כן, כן, כן, זה נכון."],
["לאט לאט נתקדם","לאט לאט נתקדם."],
["ה-ה-המסמך","ה-, ה-, המסמך."],
["זה 100,000,000 דולר","זה 100 מיליון דולר."],
["זה 100000000 דולר","זה 100 מיליון דולר."],
["זה 2,500,000 שקל","זה 2.5 מיליון שקל."],
["זה 1,000,000 שקל","זה מיליון שקל."],
["זה 5000 שקל","זה 5,000 שקל."],
["טלפון 0501234567 ות\"ז 123456789","טלפון 0501234567 ות\"ז 123456789."],
["שילמנו 5000","שילמנו 5000."],
["מיליון ומאתיים אלף","1.2 מיליון."],
["עלייה של שניים נקודה 3%","עלייה של 2.3%."],
["עלייה של 2 נקודה שלוש אחוז","עלייה של 2.3%."],
["שלוש נקודה שתיים מיליון","3.2 מיליון."],
["תשע נקודה 6,000,000","9.6 מיליון."],
["לעומת 129 9.9.25","לעומת 129 9.9.25."],
["לעומת 129 תשע לתשע עשרים וחמש","לעומת 129 תשע לתשע 25."],
["ירד מ-מאה חמישים","ירד מ-150."],
["ל-מאה עשרים","ל-120."],
["בן 36 וחצי","בן 36.5."],
["שלושים ושש ורבע","36.25."],
["עשרים וחצי אחוז","20.5%."],
["בשעה 18 וחצי","בשעה 18:30."],
["שלוש וחצי","03:30."],
["3 מיליון וחצי","3.5 מיליון."],
["שתיים וחצי מיליון","2.5 מיליון."],
["מיליון וחצי","מיליון וחצי."],
["חצי מיליון שקל","חצי מיליון שקל."],
["ב-, 60 יום","ב-60 יום."],
["זה נהדר!","זה נהדר."],
["הישיבה נקבעה ל-28 לפברואר","הישיבה נקבעה ל-28 לפברואר."],
["בתשעה לתשיעי עשרים וחמש","ב-09.09.25."],
["שני מיליארד","2 מיליארד."],
["ומיליון שקל","ומיליון שקל."],
["ב-28 בפברואר 2026 נפגשנו","ב-28 בפברואר 2026 נפגשנו."],
];
const TYPED=[
["שלוש וחצי שעות","3.5 שעות"],
["שעתיים וחצי","2.5 שעות"],
["3 וחצי שעות","3.5 שעות"],
["בן 36 וחצי","בן 36.5"],
["ב-18:00 וחצי","ב-18:30"],
["בשעה 18:00 ורבע","בשעה 18:15"],
["ב-6 וחצי","ב-6:30"],
["שש וחצי","06:30"],
["חמש ועשרים","05:20"],
["שבע וחמישה","07:05"],
["עשרים לשמונה","07:40"],
["רבע לשש","05:45"],
["בן שלוש וחצי","בן 3.5"],
["שלושים ושש וחצי","36.5"],
["לפני מאה וחמישים שנה","לפני 150 שנה"],
["בשעה שש ועשרה","בשעה 06:10"],
["בשעה שמונה עשרה ועשר","בשעה 18:10"],
["בשמונה עשרה ועשר","ב-18:10"],
["בשתיים עשרה וחצי","ב-12:30"],
["נשארים עד ששע","נשארים עד 18:00"],
["נשארים עד ששי","נשארים עד 06:00"],
["ששע וחצי","18:30"],
["זה מיליון","זה מיליון"],
["ומיליון","ומיליון"],
["במיליון","במיליון"],
["שלושה מיליון","3 מיליון"],
["מיליון ומאתיים אלף","1.2 מיליון"],
["שניים נקודה שלוש אחוז","2.3%"],
["סעיף שלוש נקודה שלוש","סעיף 3.3"],
["שלוש נקודה שתיים מיליון","3.2 מיליון"],
["עשרים ושלוש נקודה חמש מיליון","23.5 מיליון"],
["לעומת 129 נקודה תשע לעשרים וחמש","לעומת 129.9 ל-25"],
["לעומת 129 תשע לתשע עשרים וחמש","לעומת 129 תשע לתשע 25"],
["ירד מ-מאה חמישים","ירד מ-150"],
["ירד ממאה חמישים","ירד מ-150"],
["ירד מ- מאה חמישים","ירד מ-150"],
["בן שלושים ושש וחצי","בן 36.5"],
["עשרים וחצי אחוז","20.5%"],
["שלושה מיליון וחצי","3.5 מיליון"],
["שתיים וחצי מיליון","2.5 מיליון"],
["מיליון וחצי","מיליון וחצי"],
["חצי מיליון","חצי מיליון"],
["חמשת אלפים שקל","5,000 שקל"],
["מאה ושלושים אלף","130,000"],
["עשרים ושמונה לפברואר","28 לפברואר"],
["בראשון לשני עשרים ושש","ב-01.02.26"],
["כחמישים אלף","כ-50,000"],
["שני מיליארד","2 מיליארד"],
["מיליון ומיליון","מיליון ומיליון"],
["זה עלה חצי מיליון","זה עלה חצי מיליון"],
];


for(const [inp,out] of AI)test('AI: '+inp,()=>assert.strictEqual(ai(inp),out));
for(const [inp,out] of TYPED)test('הקלדה: '+inp,()=>assert.strictEqual(typed(inp),out));

test('bigWord: רק מספר עגול של מיליונים',()=>{
  assert.strictEqual(bigWord(100e6),'100 מיליון');
  assert.strictEqual(bigWord(2.5e6),'2.5 מיליון');
  assert.strictEqual(bigWord(1e6),'מיליון');
  assert.strictEqual(bigWord(123456789),null);
  assert.strictEqual(bigWord(5000),null);
});
test('mixDotted: חצי במילים וחצי בספרות',()=>{
  assert.strictEqual(stripAll(mixDotted('שניים נקודה 3%')),'2.3%');
  assert.strictEqual(stripAll(mixDotted('בנקודה 3 של הסעיף')),'בנקודה 3 של הסעיף');
});

import {findIssues} from '../lib/precheck.js';
test('בדיקה לפני ייצוא: מוצאת את המקומות החשודים',()=>{
  const P=[{body:'עלייה של שניים נקודה 3% ושל 36 וחצי.',spName:'ליאת'},{body:'נשארו עשרים אנשים',spName:'דובר 2'},
    {body:'לעומת 129 09.09.25 ו-32.13.26 כן כן.',spName:''},{body:'1. תקציב',cls:'h1'},{body:'[לא ברור] זה נהדר! לאט לאט.',spName:'לודה'},
    {body:'שלוש וחצי, 2.3%, ב-18:30, 150 שנה, כן, כן.',spName:'לודה'}];
  const got=findIssues(P).map(x=>x.i+':'+x.kind);
  assert.deepStrictEqual(got,['0:num','0:num','1:speaker','1:num','1:punct','2:date','2:date','2:repeat','4:unclear','4:excl']);
});

test('בדיקה לפני ייצוא: פסקת המשך של אותו דובר לא נחשבת "בלי דובר", רק פסקה לפני הדובר הראשון',()=>{
  const got=findIssues([{body:'פתיחה.',spName:''},{body:'שלום.',spName:'ליאת'},{body:'והמשך.',spName:''}]).map(x=>x.i+':'+x.kind);
  assert.deepStrictEqual(got,['0:speaker']);
});

// 10.12: יום וחודש סידורי (ה-28 לחמישי), ת"ז וח.פ שמוקראים ספרה אחרי ספרה
for(const [inp,out] of [
["נפגשנו ב-28 לחמישי","נפגשנו ב-28.05."],
["נפגשנו בעשרים ושמונה לחמישי","נפגשנו ב-28.05."],
["עד ה-28 לחמישי","עד ה-28.05."],
["עשרים ושמונה לחמישי עשרים ושש","28.05.26."],
["ב-3 לשנים עשר","ב-03.12."],
["אחד לשני","אחד לשני."],
["מספר ח.פ שלוש אחת שתיים חמש שש שבע שמונה תשע אחת","מספר ח.פ 312567891."],
["ח\"פ 512345678","ח.פ 512345678."],
["ח. פ. חמש אחת שתיים","ח.פ 512."],
["ה ה המשפט","ה-, ה-, המשפט."],
["ה... ה... הבית","ה-, ה-, הבית."],
["זה ב ב ב בית","זה ב-, ב-, ב-, בית."],
["כן כן כן","כן, כן, כן."],
["מתחילת עשרים עשרים ושלוש","מתחילת 2023."],
["בעשרים עשרים וחמש היינו","ב-2025 היינו."],
["פי עשרים 20 שקל","פי 20 20 שקל."],
["בספטמבר עשרים ושלוש","בספטמבר 23'."],
["מספטמבר 23 ועד מרץ 24","מספטמבר 23' ועד מרץ 24'."],
["בראשון לספטמבר עשרים ושלוש","ב-01 לספטמבר 23'."],
["ב-15 בספטמבר 2025","ב-15 בספטמבר 2025."],
["מספר חפ\"י שלוש אחת שתיים ארבע","מספר ח.פ 3124."],
["ח.פ.י. של החברה","ח.פ של החברה."],
["חפי שלוש אחת שתיים","ח.פ 312."],
["חפי אמרה","חפי אמרה."],
["תעודת זהות אפס שלוש ארבע חמש שש שבע שמונה תשע אחת","תעודת זהות 034567891."],
["טלפון אפס חמש ארבע, שלוש שתיים אחת, שש שש שש שש.","טלפון 0543216666."],
["חמש שש שבע שמונה תשע","56789."],
["היו שלוש ארבע חמש אנשים","היו שלוש ארבע חמש אנשים."],
["זה נהדר.אני הולך","זה נהדר. אני הולך."],
])test('AI: '+inp,()=>assert.strictEqual(ai(inp),out));
for(const [inp,out] of [
["נפגשנו ב-28 לחמישי","נפגשנו ב-28.05"],
["בעשרים ושמונה לחמישי","ב-28.05"],
["אחד לשני","אחד לשני"],
["ה-28 לחמישי עשרים ושש","ה-28.05.26"],
["תעודת זהות שלוש אחת שתיים ארבע","תעודת זהות 3124"],
["ח.פ חמש אחת שתיים","ח.פ 512"],
["מתחילת עשרים עשרים ושלוש","מתחילת 2023"],
["בעשרים עשרים","ב-2020"],
["בספטמבר עשרים ושלוש","בספטמבר 23'"],
["היו עשרים ושלוש","היו 23"],
["100 חמישים","150"],
["היו 100 וחמישים","היו 150"],
["150 ושלוש","153"],
["מ-100 חמישים","מ-150"],
["1000 שלוש מאות","1,300"],
["2,000 וחמש מאות","2,500"],
["2005 מאות","2,500"],
["105 עשרה","115"],
["300 אלף","300,000"],
["2020 ושלוש","2023"],
["2020 שלוש","2020 שלוש"],
["100 איש","100 איש"],
["היו שלוש ארבע חמש","היו שלוש ארבע חמש"],
])test('הקלדה: '+inp,()=>assert.strictEqual(typed(inp),out));

import {subjectOf,speakerLabel} from '../lib/export.js';
test('כותרת: סוף ההודעה / הסרטון / ההקלטה, ודובר/דוברת/דוברים',()=>{
  assert.strictEqual(subjectOf('תמליל הודעת וואטסאפ'),'ההודעה');
  assert.strictEqual(subjectOf('תמליל הודעה קולית'),'ההודעה');
  assert.strictEqual(subjectOf('תמליל סרטון וידאו'),'הסרטון');
  assert.strictEqual(subjectOf('תמליל הקלטת שיחה'),'ההקלטה');
  assert.deepStrictEqual([speakerLabel(1,'f'),speakerLabel(1,''),speakerLabel(3,'')],['דוברת','דובר','דוברים']);
});

test('sub-sections (תת סעיף)',async()=>{
  const {headingOf}=await import('../lib/doc.js');
  const {tidyParas}=await import('../lib/export.js');
  assert.deepStrictEqual(headingOf('סעיף 3.1: תקציב'),{lvl:3,n:'3.1',title:'תקציב'});
  assert.deepStrictEqual(headingOf('תת סעיף: חינוך'),{lvl:3,n:null,title:'חינוך'});
  assert.strictEqual(headingOf('סעיף 3: תקציב').lvl,1);
  const out=tidyParas([{speaker:null,text:'סעיף 2: תקציב'},{speaker:'א',text:'שלום.'},{speaker:null,text:'תת סעיף: חינוך'},{speaker:null,text:'סעיף משנה: רווחה'},{speaker:null,text:'סעיף 2.7: ספורט'}]);
  assert.deepStrictEqual(out.filter(p=>p.h).map(p=>[p.h,p.text]),[[1,'2. תקציב'],[3,'2.1 חינוך'],[3,'2.2 רווחה'],[3,'2.7 ספורט']]);
});

test('decision line forms (החלטה מספר 5, החלטה סעיף מספר 1)',async()=>{
  const {headingOf,headingAlone}=await import('../lib/doc.js');
  for(const t of ['החלטה: אושר','החלטה מספר 5: אושר','החלטה סעיף מספר 1: אושר פה אחד','החלטה 5: אושר','החלטות: א','החלטה לסעיף 3.1: אושר',"החלטה מס' חמש: אושר"])
    assert.deepStrictEqual(headingOf(t),{lvl:2,title:t},t);
  assert.strictEqual(headingOf('החלטה שלי: לא'),null);
  assert.deepStrictEqual(headingAlone('החלטה מספר 5:'),{lvl:2});
  assert.deepStrictEqual(headingAlone('החלטה סעיף מספר 1:'),{lvl:2});
});

test('meeting fillers, dictionary, learned flags (Dec 10)',async()=>{
  const {dropFillers}=await import('../lib/engine.js');
  assert.strictEqual(dropFillers('אני, אה, חושבת שזה טוב.'),'אני חושבת שזה טוב.');
  assert.strictEqual(dropFillers('אה, כן, בסדר.'),'כן, בסדר.');
  assert.strictEqual(dropFillers('אה אה אני מציע'),'אני מציע');
  assert.strictEqual(dropFillers('אהבה זה אהה טוב'),'אהבה זה טוב');
  assert.strictEqual(dropFillers('אה?'),'אה?');
  const fs=await import('node:fs');const d=await import('../lib/hebDict.js');
  d.setDict(fs.readFileSync(new URL('../public/he-words.txt',import.meta.url),'utf8'));
  for(const w of ['כאן','נעשה','בעת','יושם','תוך','ובמועצת'])assert.strictEqual(d.isWord(w),true,w);
  for(const w of ['מועץ','פרוטוקל','ראשהעיר'])assert.strictEqual(d.isWord(w),false,w);
  const {makeLearnFn}=await import('../lib/learn.js');const {stripAll}=await import('../lib/engine.js');
  const rules=[{id:'1',wrong:'כאן',right:'פה',fixed:1,kept:0},{id:'2',wrong:'מועץ',right:'מועצת',fixed:1,kept:0}];
  const fn=makeLearnFn(rules,undefined,{isWord:d.isWord});
  const out=fn('אמרו כאן חברי מועץ עיר',{auto:0,flag:0});
  assert.ok(!/f1/.test(out),'valid word not flagged');
  assert.strictEqual(stripAll(out),'אמרו כאן חברי מועצת עיר');
});

test('context rules: both sides, ok in context, suggest only elsewhere',async()=>{
  const {ctxMatch,ctxLabel,ctxExample,makeLearnFn}=await import('../lib/learn.js');
  const {stripAll}=await import('../lib/engine.js');
  assert.ok(ctxMatch('c:שאין בו|בכלל',['מסחרי','שאין','בו'],['בכלל','x']));
  assert.ok(!ctxMatch('c:שאין בו|בכלל',['מסחרי','שאין','בו'],['שם','x']));
  assert.ok(ctxMatch('b:שאין בו',['מסחרי','שאין','בו'],[]));
  assert.ok(!ctxMatch('b:שאין בו',['רחוב','יש','בו'],[]));
  assert.strictEqual(ctxExample('b:שאין בו','גנים'),'שאין בו [גנים]');
  // תיקון רק בהקשר: מרכז מסחרי ← עוגנים, רחוב נשאר גנים
  const rules=[{id:'7',wrong:'גנים',right:'עוגנים',source:'context',mode:'learn',fixed:0,kept:0,contexts:{'b:מסחרי שאין בו':{fixed:0,kept:0,mode:'always'}}}];
  const fn=makeLearnFn(rules);
  assert.strictEqual(stripAll(fn('במרכז מסחרי שאין בו גנים ',{auto:0,flag:0})),'במרכז מסחרי שאין בו עוגנים ');
  assert.strictEqual(stripAll(fn('ברחוב שאין בו גנים ',{auto:0,flag:0})),'ברחוב שאין בו גנים ');
  // מילה תקינה בהקשר, ותיקון שנלמד שמחוץ להקשר רק מציעים (לא אוטומטי)
  const r2=[{id:'8',wrong:'גנים',right:'עוגנים',source:'edit',mode:'learn',fixed:3,kept:0}];
  const ls={auto:0,flag:0};
  const fn2=makeLearnFn(r2,undefined,{okCtx:[{w:'גנים',k:'b:שאין בו'}]});
  assert.strictEqual(fn2('ברחוב שאין בו גנים ',ls),'ברחוב שאין בו גנים ');
  fn2('בחנות גנים ',ls);
  assert.strictEqual(ls.auto,0);assert.strictEqual(ls.flag,1);
});

test('punctuation learning (Dec 11)',async()=>{
  const {learnPunct,decide,autoPunct,listPunct}=await import('../lib/punct.js');
  let S={};
  for(let i=0;i<2;i++)S=learnPunct('הוא אמר שלום לכולם. אבל הישיבה נפתחה','הוא אמר, שלום לכולם. אבל, הישיבה נפתחה',S).stats;
  const d=decide(S,'הוא','אמר','שלום','');
  assert.strictEqual(d.to,',');assert.strictEqual(d.auto,true);   // כמו מילים: אוטומטי אחרי שני תיקונים עקביים (Dec 22)
  assert.strictEqual(autoPunct('הוא אמר שלום ואבל',S),'הוא אמר, שלום ואבל');
  assert.strictEqual(autoPunct('הם סיפרו שלום ואבל',S),'הם סיפרו שלום ואבל');   // הקשר אחר לא נפגע
  for(let i=0;i<4;i++)S=learnPunct('הוא אמר שלום לכולם','הוא אמר, שלום לכולם',S).stats;
  assert.strictEqual(decide(S,'הוא','אמר','שלום','').auto,true);
  assert.strictEqual(autoPunct('כולם אמר שלום ועוד','כולם אמר שלום ועוד'.length?S:S),'כולם אמר, שלום ועוד');
  // אם השארת בלי פסיק, לא מציעים
  const K=learnPunct('אני חושב שלא','אני חושב שלא',S).stats;
  assert.ok(listPunct(S).length>0);
  // מילים שונות לא נפגעות, ופסיק שהיה כבר נשאר
  assert.strictEqual(autoPunct('הוא אמר, שלום',S),'הוא אמר, שלום');
});

test('learning "after" words only from real reference words (not common words)',()=>{
  // מילים רגילות לא נלמדות מהקלדת ספרה אחריהן, אחרת מספרים 1-10 הופכים לספרות בכל התמליל
  for(const w of ['ויש','אחרי','הוא','אנשים','בערך','לפני','אבל','שלושה'])assert.strictEqual(refWordOf(w),null,w);
  assert.strictEqual(refWordOf('סעיף'),'סעיף');
  assert.strictEqual(refWordOf('בסעיף'),'סעיף');
  assert.strictEqual(refWordOf('בחדר'),'חדר');
  // ומספרים 1-10 ברוב הטקסט נשארים מילים
  assert.strictEqual(typed('באו שלושה אנשים'),'באו שלושה אנשים');
  assert.strictEqual(typed('ויש חמש'),'ויש חמש');
  assert.strictEqual(typed('סעיף חמש'),'סעיף 5');
});

test('שלושה כבאים stays in words; one-time cleanup of wrongly learned words',()=>{
  assert.strictEqual(ai('הגיעו שלושה כבאים'),'הגיעו שלושה כבאים.');
  assert.strictEqual(typed('הגיעו שלושה כבאים'),'הגיעו שלושה כבאים');
  // מילה שנלמדה בטעות גורמת להמרה, והניקוי מסיר אותה
  const bad={numStyles:{after:['סעיף','הגיעו','היו']}};
  assert.strictEqual(convertBefore('הגיעו שלושה',true,{threshold:11,styles:numStylesOf(bad)}).text,'3');
  const c=cleanLearnedAfter(bad);
  assert.deepStrictEqual(c.numStyles.after,['סעיף']);
  assert.deepStrictEqual(c.dropped,['הגיעו','היו']);
  assert.strictEqual(convertBefore('הגיעו שלושה',true,{threshold:11,styles:numStylesOf({numStyles:c.numStyles})}),null);
  assert.strictEqual(cleanLearnedAfter({numStyles:c.numStyles}),null);
});

test('מיליון ומאות: "מיליון שלוש מאות" = 1.3 מיליון, גם בכתיב מליון',()=>{
  for(const [i,o] of [['מיליון שלוש מאות','1.3 מיליון'],['מיליון מאתיים','1.2 מיליון'],['מליון שלוש מאות','1.3 מיליון'],['שני מיליון חמש מאות','2.5 מיליון'],['מיליון חמש מאות אלף','1.5 מיליון']])
    assert.strictEqual(typed(i),o,i);
});

// הקלדה אות אחרי אות (כמו בעורך): "אחת עש" + "ר" לא הופך ל-11 לפני שהוקלדה ה', ושעה אחרי "בשעה" בספרות
const keys=str=>{let t='';for(const ch of str){t+=ch;const r=convertBefore(t,ch!==' ',{threshold:11,typing:true,times:true,dates:true,styles:numStylesOf({}),exceptions:[]});if(r&&t.slice(r.start,r.end)!==r.text)t=t.slice(0,r.start)+r.text+t.slice(r.end);}return t;};
test('הקלדה אות אחרי אות: שעות היום (Dec 20)',()=>{
  for(const [i,o] of [
    ['בשעה אחת עשרה בבוקר ','בשעה 11 בבוקר '],
    ['אחת עשרהע','23:00'],['11ע','23:00'],['בשעה אחת עשרהע ','בשעה 23:00 '],
    ['בשעה שלוש בצהריים','בשעה 3 בצהריים'],['בשעה עשר בבוקר','בשעה 10 בבוקר'],
    ['בשעה שלוש וחצי ','בשעה 03:30 '],['בשעה שבע עשרים ','בשעה 07:20 '],['בשעה שש ועשרה נפגשנו','בשעה 06:10 נפגשנו'],
  ])assert.equal(keys(i),o,i);
});
