import test from 'node:test';
import assert from 'node:assert';
import * as NEW from '../lib/engine.js';
import fs from 'node:fs';
// תמונת מצב של הפלט עם הכללים של היום. אם שינית כלל בכוונה: מריצים npm run snapshot ובודקים את ההבדל
const SNAP=JSON.parse(fs.readFileSync(new URL('./engine.snapshot.json',import.meta.url),'utf8'));

const SAMPLE=`Speaker 1: (0:00) : שלום, שמי דנה כהן. בחמישה עשר בספטמבר אלפיים עשרים וחמש הגשנו, ומהאחד באוגוסט 15/9/2026 זה נמשך...
Speaker 2: (0:05) : [crosstalk] כן -- אני אה חושבת שזה עלה עשרים ושלוש אחוז, חמשת אלפים שקל ושני מיליון דולר!
Speaker 1: (0:09) : בשעה שלוש וחצי הוא אמר "אני לא חתמתי" ו-ו-והלך. 5 ילדים, 20 24, 12000 איש [inaudible] [laughter]
Speaker 3: (1:02:33) : מ-מ-מזהירות רו-- עו"ד לוי אמר: נקבע ל14 בינואר. מה?!
Speaker 2: (1:03:00) : תגידי, את מבינה? הלכנו בשנה שעברה. אחד עשר אנשים, תשע מאות אלף, עשרה אחוז`;

test('default params give the same output as the saved snapshot',()=>{
  const cfg={opts:{},year:'2026',kwText:NEW.DEFAULT_KW};
  const a=NEW.runPipeline(SAMPLE,cfg);
  assert.deepStrictEqual(a.lines.map(({t,...l})=>l),SNAP.lines);
  assert.deepStrictEqual(a.report,SNAP.report);
});

test('changed params take effect',()=>{
  const r=NEW.runPipeline(SAMPLE,{opts:{},year:'2026',params:{dateSep:'/',dateYear:4,timePad:false,numMin:20,thousands:false,
    ellipsisTo:'.',keepExclaim:true,quoteChar:'"',unclearText:'[ל"ב]',crossText:'(מדברים יחד)'}});
  const t=r.lines.map(l=>NEW.stripAll(l.content)).join('\n');
  assert.ok(t.includes('ב-15 בספטמבר 2025'),t); // חודש בשם נשאר במילה (ליאת)
  assert.ok(t.includes('15/09/2026'));
  assert.ok(t.includes('בשעה 3:30'));
  assert.ok(t.includes('12000'));
  assert.ok(t.includes('[ל"ב]'));
  assert.ok(t.includes('(מדברים יחד)'));
  assert.ok(t.includes('"אני לא חתמתי"'));
  assert.ok(/דולר!$/m.test(t));
  assert.ok(t.includes('עשרים ושלוש') || t.includes('23%'));   // אחוזים תמיד בספרות
});

test('timestamps are kept per paragraph, the first line of a merged paragraph wins',()=>{
  const r=NEW.runPipeline(`Speaker 2: (0:00) : מקום X בחלקי.
Speaker 1: (0:03) : לא, לא. באתי לבדיקה אצלכם. אתם 
Speaker 1: (0:47) : אמורים גם להגיד לי.
Speaker 2: (1:21) : שנייה, שנייה.`,{opts:{},year:'2026'});
  const speakers=r.lines.filter(l=>l.speaker);
  assert.deepStrictEqual(speakers.map(l=>l.t),[0,3,81]);
});

test('מיליון ואחריו מאות אלפים: 2 מיליון 254 ← 2.254 מיליון',()=>{
  const f=t=>NEW.stripAll(NEW.runPipeline(t,{opts:{},year:"2026",kwText:NEW.DEFAULT_KW}).lines.map(l=>l.content).join(''));
  assert.strictEqual(f('הסכום 2 מיליון 254 שקל.'),'הסכום 2.254 מיליון שקל.');
  assert.strictEqual(f('הסכום 2 מיליון 254 אלף שקל.'),'הסכום 2.254 מיליון שקל.');
  assert.strictEqual(f('הסכום 2 מיליון 250.'),'הסכום 2.25 מיליון.');
  assert.strictEqual(f('יש מיליון וחצי.'),'יש מיליון וחצי.');
  assert.strictEqual(f('2 מיליון וחצי.'),'2.5 מיליון.');
});

test('מיליון ואחריו אלפים: שני מיליון ו-200,000 ← 2.2 מיליון',()=>{
  const f=t=>NEW.stripAll(NEW.runPipeline(t,{opts:{},year:"2026",kwText:NEW.DEFAULT_KW}).lines.map(l=>l.content).join(''));
  assert.strictEqual(f('הסכום שני מיליון ו-200,000 שקל.'),'הסכום 2.2 מיליון שקל.');
  assert.strictEqual(f('הסכום שני מיליון ומאתיים אלף שקל.'),'הסכום 2.2 מיליון שקל.');
  assert.strictEqual(f('הסכום שני מיליון מאתיים אלף שקל.'),'הסכום 2.2 מיליון שקל.');
  assert.strictEqual(f('הסכום שני מיליון ומאתיים חמישים וארבעה אלף שקל.'),'הסכום 2.254 מיליון שקל.');
  assert.strictEqual(f('הסכום מיליון ומאה אלף שקל.'),'הסכום 1.1 מיליון שקל.');
});
