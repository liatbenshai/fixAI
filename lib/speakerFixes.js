// למידה מתיקוני דוברים: הטקסט הגולמי (אחרי הזיהוי החכם) מול הנוסח הסופי.
// פסקה שהמערכת שייכה לאדם אחד וליאת העבירה לאחר נשמרת כדוגמה לטעות, וממנה Claude לומד בזיהוי הבא.
// כללי ליאת: הכול כללי (לא לפי לקוח), ושום דבר לא נשמר בלי אישורה (ראו learnReview).
import {normW} from './recorderSheet.js';
import {pairSnap} from './spSnap.js';

const GENERIC=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
export const MAX_FIXES=40;
const nameKey=s=>normW(String(s||'').replace(/:\s*$/,'')).join(' ');
const openOf=t=>normW(t).slice(0,8).join(' ');
const keyOf=t=>normW(t).slice(0,4).join(' ');

/* raw: הטקסט הגולמי כפי שנשמר בעבודה. paras: [{speaker,text}] מהנוסח הסופי.
   מחזיר [{open, was, now}] לכל פסקה שהמערכת שייכה לשם אמיתי וליאת שינתה */
export function speakerCorrections(rawLines,paras){
  const ps=paras.filter(p=>p.speaker&&p.text&&String(p.text).trim());
  const out=[];let at=0;
  rawLines.forEach(l=>{
    const k=keyOf(l.content);if(!k)return;
    // הפסקה הבאה בסדר עם אותה תחילה (חלון קצר, כי פסקאות נמחקות או מתפצלות)
    // פסקאות המשך (cont) לא נספרות בחלון: שורות גולמיות בלי תווית לא נכנסות לרשימה, ולכן הן מפרידות בין שורות מתויגות
    let j=-1;for(let q=at,seen=0;q<ps.length&&seen<6;q++){if(keyOf(ps[q].text)===k){j=q;break;}if(!ps[q].cont)seen++;}
    if(j<0)return;
    at=j+1;
    const was=String(l.speaker||'').trim(),now=String(ps[j].speaker||'').trim();
    if(!was||GENERIC.test(was)||!now||GENERIC.test(now))return;
    if(nameKey(was)===nameKey(now))return;
    out.push({open:openOf(l.content),was,now});
  });
  return out;
}
export const fixKey=f=>'sp|'+f.open+'|'+f.was+'|'+f.now;

// ריכוז להצגה: כמה פעמים הוחלף מי באיזה
export function confusions(fixes){
  const m=new Map();
  fixes.forEach(f=>{const k=f.was+'>'+f.now;const o=m.get(k)||{was:f.was,now:f.now,n:0};o.n++;m.set(k,o);});
  return [...m.values()].sort((a,b)=>b.n-a.n);
}
export function mergeSpFixes(old,add){
  const seen=new Set();const out=[];
  [...(add||[]),...(old||[])].forEach(f=>{const k=fixKey(f);if(seen.has(k))return;seen.add(k);out.push(f);});
  return out.slice(0,MAX_FIXES);
}
// מה שנשלח ל-Claude: רק תיקונים של אנשים שמופיעים בעבודה הזו
export function fixesForPrompt(fixes,names){
  const ns=(names||[]).map(nameKey).filter(Boolean);
  const has=n=>!ns.length||ns.some(x=>x===nameKey(n)||nameKey(n).includes(x)||x.includes(nameKey(n)));
  return (fixes||[]).filter(f=>has(f.was)&&has(f.now)).slice(0,25)
    .map(f=>`paragraph starting "${f.open}": was assigned to ${f.was}, the transcriber corrected it to ${f.now}`);
}

// אותו דבר לפי תמונת המצב של הזיהוי החכם (meta.spSnap), כשהטקסט הגולמי של העבודה הוא בתוויות כלליות של התוכנה
export function snapCorrections(snap,paras){
  return pairSnap(snap,paras).filter(x=>!x.fixed&&x.was&&x.now&&!GENERIC.test(x.was)&&!GENERIC.test(x.now)&&nameKey(x.was)!==nameKey(x.now))
    .map(x=>({open:openOf(x.text),was:x.was,now:x.now}));
}
