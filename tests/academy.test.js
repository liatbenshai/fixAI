// כללי הפיסוק של האקדמיה: כל כלל בנפרד, ושהם עובדים בצנרת ובבדיקה לפני ייצוא. הרצה: npm test
import test from 'node:test';
import assert from 'node:assert';
import {applyAcademy,AUTO_RULES,SUGGESTIONS} from '../lib/academy/index.js';
import * as sa from '../lib/academy/spaceAfter.js';
import * as br from '../lib/academy/brackets.js';
import * as rp from '../lib/academy/repeated.js';
import {runPipeline,stripAll} from '../lib/engine.js';
import {findIssues} from '../lib/precheck.js';
import {OPTIONS} from '../lib/files.js';

test('רווח אחרי סימן פיסוק',()=>{
  assert.equal(sa.fix('שלום,עולם'),'שלום, עולם');
  assert.equal(sa.fix('למה?כי כך'),'למה? כי כך');
  assert.equal(sa.fix('אמר:כן'),'אמר: כן');
  assert.equal(sa.fix('סיימנו.בואו'),'סיימנו. בואו');
});
test('רווח אחרי פיסוק: לא נוגע במספרים, שעות, כתובות ואותיות בודדות',()=>{
  for(const t of ['12,500 שקל','בשעה 06:10','01.02.26','www.google.co.il','ת.ז','שלום, עולם','http://a.b'])assert.equal(sa.fix(t),t);
});
test('סוגריים',()=>{
  assert.equal(br.fix('אמר(בצחוק) והלך'),'אמר (בצחוק) והלך');
  assert.equal(br.fix('אמר ( בצחוק ) והלך'),'אמר (בצחוק) והלך');
  assert.equal(br.fix('(צוחק)הוא אמר'),'(צוחק)הוא אמר'.replace(')ה',') ה'));
  assert.equal(br.fix('אמר (בצחוק) והלך'),'אמר (בצחוק) והלך');
});
test('סימן כפול',()=>{
  assert.equal(rp.fix('כן,, בסדר'),'כן, בסדר');
  assert.equal(rp.fix('כן.. בסדר'),'כן. בסדר');
  assert.equal(rp.fix('כן... בסדר'),'כן... בסדר');
  assert.equal(rp.fix('מה??'),'מה??');
});
test('כל הכללים דולקים כברירת מחדל ואפשר לכבות כל אחד',()=>{
  const ids=[...AUTO_RULES.map(r=>r.id),...SUGGESTIONS.map(r=>r.id)];
  ids.forEach(id=>assert.ok(OPTIONS.some(o=>o[0]===id),id+' חסר בהגדרות'));
  assert.equal(applyAcademy('שלום,עולם'),'שלום, עולם');
  assert.equal(applyAcademy('שלום,עולם',id=>id!=='acSpaceAfter'),'שלום,עולם');
});
const run=(txt,opts={})=>stripAll(runPipeline('Speaker 1: (0:03) : '+txt,{opts,params:{},year:'2026',speakerMap:{'Speaker 1':'אלי'},genderMap:{}}).lines[0].content);
test('בצנרת: דלוק מההתחלה, ונכבה בהגדרות',()=>{
  assert.match(run('אמר(בצחוק) שלום,עולם'),/אמר \(בצחוק\) שלום, עולם/);
  assert.match(run('אמר:כן'),/אמר: כן/);
  assert.match(run('אמר:כן',{acSpaceAfter:false}),/אמר:כן/);
});
const issues=(t,o)=>findIssues([{body:t,spName:'אלי',cls:''}],o).filter(x=>x.kind==='academy');
test('הצעות בלבד: לא משנות טקסט, ואפשר לכבות',()=>{
  assert.equal(issues('תפוחים, אגסים, ושזיפים.').length,1);
  // מקרים שהפסיק לפני ו' בהם תקין: לא מציעים
  for(const t of ['הוא בא הביתה, והיא יצאה לעבודה.','קנינו לחם, וכשחזרנו הביתה אכלנו.','אכלנו תפוחים, ושתינו מים.','היא ישבה, ושתקה.'])assert.equal(issues(t).length,0,t);
  assert.equal(issues('הוא אמר "שלום" והלך.').length,1);
  assert.equal(issues('מה?? כן!!').length,2);
  assert.equal(issues('תפוחים, אגסים, ושזיפים.',{acSugVav:false}).length,0);
  assert.equal(issues('הוא אמר: "שלום" והלך.').length,0);
});
test('טקסט אמיתי בעברית: ההצעות מופיעות בלי שום למידה',()=>{
  const t='הוא אמר "אנחנו נגיע מחר" ואז הלך. קנינו תפוחים, אגסים, ושזיפים בשוק. היא שאלה \'מתי זה קורה\' והוא ענה מיד.';
  const r=issues(t);
  assert.equal(r.length,3);
  assert.ok(r.some(x=>/ושזיפים/.test(x.word))&&r.some(x=>x.word==='אמר')&&r.some(x=>x.word==='שאלה'));
});
import * as al from '../lib/academy/noCommaAlaa.js';
import * as op from '../lib/academy/commaAfterOpener.js';
test('אין… אלא: בלי פסיק (סעיף 9)',()=>{
  assert.equal(al.fix('אין כאן, אלא דברים בטלים.'),'אין כאן אלא דברים בטלים.');
  assert.equal(al.fix('אינך, אלא טועה.'),'אינך אלא טועה.');
  for(const t of ['אין כאן אלא דברים בטלים.','הצעתי זו נובעת לא רק מהשקפתי, אלא גם מנימוקים מעשיים.','אין לו כסף, אלא גם חובות.','הוא בא, אלא שהיא יצאה.'])assert.equal(al.fix(t),t,t);
});
test('פסיק אחרי אדרבה/להפך/לא ולא בראש משפט (סעיף 6)',()=>{
  assert.equal(op.fix('אדרבה הוא צדק.'),'אדרבה, הוא צדק.');
  assert.equal(op.fix('זה לא נכון. להפך אמלא את בקשתך.'),'זה לא נכון. להפך, אמלא את בקשתך.');
  assert.equal(op.fix('לא ולא אתה טועה.'),'לא ולא, אתה טועה.');
  for(const t of ['אדרבה, הוא צדק.','הוא עשה להפך מכפי שביקשו.','הוא אמר אדרבה וכך עשה.','להפך מזה היה נכון.'])assert.equal(op.fix(t),t,t);
});
test('הצעות נוספות: שאלה עקיפה ואבל',()=>{
  assert.equal(issues('שאלתי אותו מה השעה?').length,1);
  assert.equal(issues('הוא שאל: מה השעה?').length,0);
  assert.equal(issues('שאלתי אותו מה השעה.').length,0);
  assert.equal(issues('יש לתמוך בהליכה לקראת הדמוקרטיה אבל כל אחד צריך ללכת בקצב שלו.').length,1);
  assert.equal(issues('יש לתמוך בהליכה לקראת הדמוקרטיה, אבל כל אחד צריך ללכת בקצב שלו.').length,0);
  assert.equal(issues('חיכיתי שתמשיך לגולל את סיפורה המרתק אבל היא שתקה.').length,0);
});
import * as nb from '../lib/academy/noPunctBeforeBracket.js';
import * as rg from '../lib/academy/range.js';
import * as gs from '../lib/academy/gershayim.js';
test('בלי פיסוק לפני סוגריים (סעיף 20)',()=>{
  assert.equal(nb.fix('הוא אמר, (בצחוק) והלך'),'הוא אמר (בצחוק) והלך');
  assert.equal(nb.fix('הוא אמר: (בצחוק) והלך'),'הוא אמר (בצחוק) והלך');
  for(const t of ['הלך. (צוחק) ואז חזר','בבחינה (א) חלק עיוני','יש 5, (1) ו-(2)','אמר (בצחוק) והלך'])assert.equal(nb.fix(t),t,t);
});
test('טווח בקו בלי רווחים (סעיף 18)',()=>{
  assert.equal(rg.fix('עמ\' 46 - 53'),'עמ\' 46–53');
  assert.equal(rg.fix('בין 16:00 – 18:00'),'בין 16:00–18:00');
  for(const t of ['ב-20','050-1234567','כן - לא','סעיף 3 - החלטה'])assert.equal(rg.fix(t),t,t);
});
test('גרשיים בראשי תיבות (סעיפים 29-31)',()=>{
  assert.equal(gs.fix("ד''ר כהן וצה''ל"),'ד"ר כהן וצה"ל');
  for(const t of ["הוא אמר ''כן'' והלך",'ד"ר כהן',"מס' 5"])assert.equal(gs.fix(t),t,t);
});
test('הצעה: בלי פסיק לפני מה ש/מי ש',()=>{
  assert.equal(issues('אני יודע, מה שהוא רוצה.').length,1);
  assert.equal(issues('אני יודע, כל מי שהגיע ראה.').length,1);
  assert.equal(issues('אני יודע שהוא רוצה.').length,0);
});

test('מקף: מילה שלמה בסוף משפט לא נקטעת, ותחילית בודדת כן',async()=>{
  const {setDict}=await import('../lib/hebDict.js');
  const fs=await import('node:fs');
  setDict(fs.readFileSync(new URL('../public/he-words.txt',import.meta.url),'utf8'));
  assert.equal(run('אני רוצה ללכת-'),'אני רוצה ללכת.');
  assert.equal(run('זה היה טוב—'),'זה היה טוב.');
  assert.equal(run('רו--'),'רו-,');
  assert.equal(run('אני ו רציתי'),'אני ו-, רציתי.');
  assert.equal(run('הוא ה בית'),'הוא ה-, בית.');
  assert.equal(run('אני ו-- רציתי'),'אני ו-, רציתי.');
  assert.equal(run('סעיף ב לחוזה'),'סעיף ב לחוזה.');
  assert.equal(run('א, ב, ג'),'א, ב, ג.');
});
