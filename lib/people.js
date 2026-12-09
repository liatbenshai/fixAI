'use client';
/* רשימת אנשים בשדה של דף הייצוא (נוכחים, משתתפים, חסרים...): שורה לכל אחד, "שם- תפקיד".
   הערך נשמר כטקסט של כמה שורות, כמו קודם, כך שהייצוא לא משתנה. */

// שדות שהם רשימת אנשים, לפי השם שלהם בדף
export const LIST_RE=/נוכחים|משתתפים|חסרים|נעדרים|מוזמנים|בעלי תפקידים|עדים|מותב|חברי|דירקטורים|סגל/;
export const isListField=(name,def)=>LIST_RE.test(name)||/\/\//.test(def||'');

const DASH=/\s*[-–—]\s*/;
function personOf(s){
  const t=String(s||'').replace(/[‎‏]/g,'').replace(/^[\s•·*]+|[\s,;]+$/g,'').trim();
  if(!t)return null;
  // "שם- תפקיד" או "שם – תפקיד" (מקף עם רווח בצד אחד לפחות)
  let m=t.match(/^(.+?)(?:\s+[-–—]\s*|\s*[-–—]\s+)(.+)$/);
  // מקף צמוד ("מרחב-יו"ר הדירקטוריון"): רק כשאחריו תפקיד עם גרשיים או כמה מילים, כדי ש"בן-דוד" יישאר שם
  if(!m){const k=t.match(/^(.+?)[-–—](.+)$/);if(k&&(/["״]/.test(k[2])||/\s/.test(k[2].trim())))m=k;}
  if(m)return {name:m[1].trim(),role:m[2].trim()};
  return {name:t,role:''};
}

// טקסט חופשי (גם שורה אחת עם פסיקים) לרשימה של {name,role}
export function parsePeople(text){
  const s=String(text||'').replace(/\r/g,'').trim();
  if(!s)return [];
  const lines=s.split('\n').map(x=>x.trim()).filter(Boolean);
  let parts;
  if(lines.length===1){
    // שורה אחת: כל פסיק מפריד בין אנשים
    parts=lines[0].split(/\s*[,;]\s*/);
  }else{
    // כמה שורות: כל שורה איש אחד. פסיק ראשון בלי מקף = תפקיד ("עו"ד יוסי כהן, יו"ר")
    parts=lines.map(l=>DASH.test(l)?l:l.replace(/,\s*/,' - '));
  }
  return parts.map(personOf).filter(Boolean);
}

export const lineOf=p=>p.role?`${p.name}- ${p.role}`:p.name;
export const textOfPeople=list=>list.filter(p=>(p.name||'').trim()).map(p=>lineOf({name:p.name.trim(),role:(p.role||'').trim()})).join('\n');

// איך הרשימה יוצאת בקובץ: אם בדף ברירת המחדל היא שורה אחת עם פסיקים (נקסטקום), גם הרשימה יוצאת כך. אחרת שורה לכל אחד
export const joinerOf=def=>def&&!/\/\//.test(def)&&/,/.test(def)?', ':'\n';
export const peopleText=(list,def)=>textOfPeople(list).split('\n').filter(Boolean).join(joinerOf(def));
