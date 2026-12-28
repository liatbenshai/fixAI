'use client';
/* רשימת המשתתפים של הלקוח (תיקייה): שם, תפקיד, קבוע או מזדמן. נשמרת בתיקייה (folder.roster) בלי שינוי במסד.
   בעבודה חדשה של אותו לקוח הקבועים מסומנים מראש, והנבחרים נכנסים לרשימת הדוברים. */
import {parseFull} from './names.js';

// "מר ירון סלמן- חבר מועצה" -> {name:'ירון סלמן', full:'מר ירון סלמן, חבר מועצה', gender:'m'}
const F_TITLE=/^(גב['׳]|גברת|הגב['׳])$/,M_TITLE=/^(מר|הרב|אדון)$/;
export function personOf(line){
  let t=String(line||'').replace(/[\u200e\u200f]/g,'').replace(/^[\s\-–•·*\d.)]+/,'').trim();
  if(!t)return null;
  t=t.replace(/\s*\t+\s*/g,' ').replace(/\s+[-–—]\s*|\s*[-–—]\s+/,', ').replace(/\s+/g,' ').trim();
  const f=parseFull(t);if(!f)return null;
  const title=(f.title||'').split(' ')[0]||'';
  const g=F_TITLE.test(title)?'f':M_TITLE.test(title)?'m':(/(ית|ת)$/.test((f.role||'').split(/[\s,]/)[0]||'')&&f.role?'f':'');
  return {name:[f.first,f.last].filter(Boolean).join(' '),full:t,gender:g};
}
export const roleOfEntry=e=>{const f=parseFull(e.full||'');return (e.role!=null&&e.role!==''?e.role:(f&&f.role))||'';};
export const keyOf=e=>String(e.name||'').replace(/\s+/g,' ').trim();

// טקסט מודבק (שורה לכל אחד) לרשימה
export function parseRoster(text,perm=false){
  return String(text||'').split(/\r?\n/).map(personOf).filter(p=>p&&p.name).map(p=>({name:p.name,full:p.full,gender:p.gender,perm:!!perm}));
}
// מוסיף לרשימה את מי שחסר (לפי שם). מי שכבר קיים נשאר כמו שהוא, חוץ מהשלמת תפקיד חסר
export function mergeRoster(old,add){
  const out=(old||[]).map(e=>({...e}));
  (add||[]).forEach(a=>{
    if(!keyOf(a))return;
    const e=out.find(x=>keyOf(x)===keyOf(a));
    if(!e)out.push({...a});
    else{if(!e.full&&a.full)e.full=a.full;if(!e.gender&&a.gender)e.gender=a.gender;}
  });
  return out;
}
// איש מהרשימה -> שורה ברשימת הדוברים של עבודה חדשה
export function clientOf(e,meeting){
  const role=roleOfEntry(e);
  if(meeting)return {name:e.name,gender:e.gender||'',full:e.full||e.name,autoName:true};
  return {name:e.name,gender:e.gender||'',...(role?{role}:{})};
}
// הרשימה כטקסט (להעתקה או להורדה)
export const rosterText=list=>(list||[]).map(e=>e.full||e.name).join('\n');
// הדוברים שנכנסו לעבודה ועוד לא ברשימה נשמרים בה כמזדמנים. הקיימים לא משתנים
export function rememberSpeakers(roster,names,meeting){
  const add=(names||[]).filter(c=>(c.name||'').trim()).map(c=>({name:c.name.trim(),full:meeting?(c.full||'').trim():'',gender:c.gender||'',role:meeting?'':(c.role||''),perm:false}));
  const m=mergeRoster(roster,add);
  return m.length===(roster||[]).length?null:m;
}
