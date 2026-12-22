'use client';
/* רשימת אנשים בשדה של דף הייצוא (נוכחים, משתתפים, חסרים...): שורה לכל אחד, "שם- תפקיד".
   הערך נשמר כטקסט של כמה שורות, כמו קודם, כך שהייצוא לא משתנה. */

// שדות שהם רשימת אנשים, לפי השם שלהם בדף
export const LIST_RE=/נוכחים|משתתפים|חסרים|נעדרים|מוזמנים|בעלי תפקידים|עדים|מותב|חברי|דירקטורים|סגל|התובע|הנקבל/;
export const isListField=(name,def)=>LIST_RE.test(name)||/\/\//.test(def||'');

const DASH=/\s*[-–—]\s*/;
function personOf(s){
  const t=String(s||'').replace(/[‎‏]/g,'').replace(/^[\s•·*]+|[\s,;]+$/g,'').trim();
  if(!t)return null;
  // "שם- תפקיד" או "שם – תפקיד" (מקף עם רווח בצד אחד לפחות)
  let m=t.match(/^(.+?)(?:\s+[-–—]\s*|\s*[-–—]\s+)(.+)$/);
  // מקף צמוד ("מרחב-יו"ר הדירקטוריון"): רק כשאחריו תפקיד עם גרשיים או כמה מילים, כדי ש"בן-דוד" יישאר שם
  if(!m){const k=t.match(/^(.+?)[-–—](.+)$/);if(k&&(/["״]/.test(k[2])||/\s/.test(k[2].trim())))m=k;}
  const nameRole=m?{name:m[1].trim(),role:m[2].trim()}:{name:t,role:''};
  // כינוי בסוגריים בסוף השורה ("פרו"פ טל אבגד, שופט (השופט ט')"): נשמר לבד, כדי שיוצא תמיד בסוף
  const k=nameRole.role||nameRole.name;
  const a=k.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if(a&&a[1]){if(nameRole.role)nameRole.role=a[1];else nameRole.name=a[1];nameRole.alias=a[2].trim();}
  return nameRole;
}
// דף שבו הרשימות כתובות "שם, תפקיד (כינוי)" ולא "שם- תפקיד": לפי ברירת המחדל של שדה ברשימה (שורות מופרדות ב-//, פסיק ואין מקף)
export const commaStyleOf=defs=>(defs||[]).some(d=>{
  const first=String(d||'').split('//')[0];
  return /\/\//.test(d||'')&&/,/.test(first)&&!/\s[-–—]\s|[א-ת"][-–—]\s/.test(first);
});

// טקסט חופשי (גם שורה אחת עם פסיקים) לרשימה של {name,role}
export function parsePeople(text,comma=false){
  const s=String(text||'').replace(/\r/g,'').trim();
  if(!s)return [];
  const lines=s.split('\n').map(x=>x.trim()).filter(Boolean);
  let parts;
  if(comma){
    // "שם, תפקיד (כינוי)": שורה לכל אחד, הפסיק הראשון מפריד בין שם לתפקיד
    return lines.map(l=>{const a=l.match(/^(.*?)\s*\(([^()]+)\)\s*$/);const body=a&&a[1]?a[1]:l;
      const i=body.indexOf(',');const name=(i<0?body:body.slice(0,i)).trim();if(!name)return null;
      const p={name,role:i<0?'':body.slice(i+1).trim()};if(a&&a[1])p.alias=a[2].trim();return p;}).filter(Boolean);
  }
  if(lines.length===1){
    // שורה אחת: כל פסיק מפריד בין אנשים
    parts=lines[0].split(/\s*[,;]\s*/);
  }else{
    // כמה שורות: כל שורה איש אחד. פסיק ראשון בלי מקף = תפקיד ("עו"ד יוסי כהן, יו"ר")
    parts=lines.map(l=>DASH.test(l)?l:l.replace(/,\s*/,' - '));
  }
  return parts.map(personOf).filter(Boolean);
}

export const lineOf=(p,comma=false)=>{
  const al=(p.alias||'').trim()?` (${p.alias.trim()})`:'';
  return (p.role?(comma?`${p.name}, ${p.role}`:`${p.name}- ${p.role}`):p.name)+al;
};
export const textOfPeople=(list,comma=false)=>list.filter(p=>(p.name||'').trim()).map(p=>lineOf({name:p.name.trim(),role:(p.role||'').trim(),alias:(p.alias||'').trim()},comma)).join('\n');

// איך הרשימה יוצאת בקובץ: אם בדף ברירת המחדל היא שורה אחת עם פסיקים (נקסטקום), גם הרשימה יוצאת כך. אחרת שורה לכל אחד
export const joinerOf=def=>def&&!/\/\//.test(def)&&/,/.test(def)?', ':'\n';
export const peopleText=(list,def,comma=false)=>textOfPeople(list,comma).split('\n').filter(Boolean).join(joinerOf(def));
