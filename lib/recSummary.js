// סיכום ההקלטה לפני שמתחילים לעבוד: אורך, כמה דוברים זוהו, מי מהרשימה נשמע ומי חסר, ומה חשוד.
// כלל: שום שם לא מנחש. "נשמע" = יש לו דובר שזוהה בראיה מהטקסט; "נזכר" = השם מופיע בטקסט בלי שיוך לדובר.
import {parseLines} from './engine.js';
import {fmtTime} from './doc.js';

const TS=/[\(\[]\s*(\d{1,2}(?::\d{1,2}){1,2})\s*[\)\]]/g;
export function lastTextTime(raw){
  let max=null,m;TS.lastIndex=0;
  while((m=TS.exec(String(raw||'')))){
    const p=m[1].split(':').map(Number);
    const s=p.length===3?p[0]*3600+p[1]*60+p[2]:p[0]*60+p[1];
    if(max==null||s>max)max=s;
  }
  return max;
}
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// השם הפרטי בטקסט, עם אות שימוש אפשרית לפניו (ל/ב/מ/ה/ו/ש/כ)
export function mentioned(raw,name){
  const first=String(name||'').trim().split(/\s+/)[0];
  if(!first||first.length<2)return false;
  return new RegExp('(^|[^א-ת])[ולבמהשכ]{0,2}'+esc(first)+'(?![א-ת])').test(raw);
}

// p: {raw, rows (שיוך הדוברים), names (רשימת הלקוח), prevNames (מהדיון הקודם בתיקייה), duration (שניות)}
export function recSummary({raw='',rows=[],names=[],prevNames=[],duration=null}){
  const lines=parseLines(raw);
  const textLen=lastTextTime(raw);
  const listed=names.map(c=>{
    const n=c.name.trim();
    const row=rows.find(r=>r.name&&r.name.trim()===n);
    return {name:n,full:(c.full||'').trim(),status:row?'heard':mentioned(raw,n)?'mentioned':'missing',why:row?row.why:'',sure:row?!!row.sure:false,count:row?row.count:0};
  });
  const out={duration,textLen,speakers:rows.length,paragraphs:lines.length,listed,
    heard:listed.filter(x=>x.status==='heard'),mentioned:listed.filter(x=>x.status==='mentioned'),
    missing:listed.filter(x=>x.status==='missing'),unnamed:rows.filter(r=>!(r.name||'').trim()),flags:[]};
  const f=out.flags;
  if(rows.length&&names.length&&rows.length>names.length)f.push(`בפלט ${rows.length} דוברים וברשימה ${names.length}. ייתכן שחסר מישהו ברשימה, או שדובר אחד פוצל לשניים.`);
  if(rows.length&&names.length&&rows.length<names.length)f.push(`בפלט ${rows.length} דוברים וברשימה ${names.length}. ייתכן ששני דוברים התאחדו, או שמישהו מהרשימה לא דיבר.`);
  rows.filter(r=>r.name&&!r.sure).forEach(r=>f.push(`${r.name} שויך לפי ראיה חלשה (${r.why||'סדר הדיבור'}). כדאי לוודא.`));
  rows.filter(r=>r.count<=1&&rows.length>2).forEach(r=>f.push(`"${r.orig}" דיבר שורה אחת בלבד. אולי זיהוי שגוי של דובר.`));
  if(duration&&textLen!=null){
    if(textLen>duration*1.05+10)f.push(`התמלול מגיע עד ${fmtTime(textLen,true)} וההקלטה באורך ${fmtTime(duration,true)}. ייתכן שזה לא הקובץ הנכון.`);
    else if(textLen<duration*0.7)f.push(`התמלול נגמר ב-${fmtTime(textLen,true)} וההקלטה באורך ${fmtTime(duration,true)}. ייתכן שחלק מההקלטה לא תומלל.`);
  }
  if(prevNames.length&&rows.length&&!listed.some(x=>x.status!=='missing')&&!prevNames.some(n=>mentioned(raw,n)))
    f.push('אף אחד מהדוברים הקודמים של הלקוח לא נשמע או נזכר בטקסט. כדאי לוודא שהקובץ שייך ללקוח הזה.');
  return out;
}
