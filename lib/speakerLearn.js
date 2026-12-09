// למידה מהתמלילים הגמורים: הרגלי הדיבור של כל דובר אצל אותו לקוח (תיקייה).
// כשעבודה מסתיימת, נשמרים לכל דובר הביטויים שהוא פותח בהם וביטויים שחוזרים אצלו ולא אצל אחרים.
// בזיהוי הבא אצל אותו לקוח, Claude מקבל את ההרגלים האלה כרמז.
import {normW} from './recorderSheet.js';

const GENERIC=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
const KEEP=12;

/* paras: [{speaker, text}] מהמסך הגמור. מחזיר {name: {n, openers:{phrase:count}, grams:{phrase:count}}} */
export function habitsOf(paras){
  const by={};
  paras.forEach(p=>{
    if(!p.speaker||GENERIC.test(p.speaker.trim()))return;
    const w=normW(p.text);if(!w.length)return;
    const o=by[p.speaker]||(by[p.speaker]={n:0,openers:{},grams:{}});
    o.n++;
    if(w.length>=2){const op=w.slice(0,Math.min(3,w.length)).join(' ');o.openers[op]=(o.openers[op]||0)+1;}
    const seen=new Set();
    for(let i=0;i+3<=w.length;i++){const g=w.slice(i,i+3).join(' ');if(seen.has(g))continue;seen.add(g);o.grams[g]=(o.grams[g]||0)+1;}
  });
  // ביטוי של שלוש מילים נחשב הרגל רק אם הוא חוזר אצל הדובר הזה, ולא אצל אחרים
  const total={};Object.values(by).forEach(o=>Object.entries(o.grams).forEach(([g,c])=>{total[g]=(total[g]||0)+c;}));
  const out={};
  Object.entries(by).forEach(([name,o])=>{
    const op=Object.entries(o.openers).filter(([,c])=>c>=2).sort((a,b)=>b[1]-a[1]).slice(0,KEEP);
    const gr=Object.entries(o.grams).filter(([g,c])=>c>=3&&c/total[g]>=0.8).sort((a,b)=>b[1]-a[1]).slice(0,KEEP);
    out[name]={n:o.n,openers:Object.fromEntries(op),grams:Object.fromEntries(gr)};
  });
  return out;
}
const top=(m,k)=>Object.fromEntries(Object.entries(m||{}).sort((a,b)=>b[1]-a[1]).slice(0,k));
// מיזוג ההרגלים החדשים לשמורים בתיקייה
export function mergeHabits(old,add){
  const out={...(old||{})};
  Object.entries(add||{}).forEach(([name,h])=>{
    const o=out[name]||{n:0,openers:{},grams:{}};
    const sum=(a,b)=>{const r={...a};Object.entries(b||{}).forEach(([k,v])=>{r[k]=(r[k]||0)+v;});return r;};
    out[name]={n:(o.n||0)+h.n,openers:top(sum(o.openers,h.openers),KEEP),grams:top(sum(o.grams,h.grams),KEEP)};
  });
  return out;
}
// ההרגלים בצורה שנשלחת ל-Claude: [{name, phrases}]
export function habitsForPrompt(habits,names){
  if(!habits)return [];
  return Object.entries(habits).filter(([n])=>!names||names.some(x=>x===n||String(x).includes(n)||n.includes(x)))
    .map(([name,h])=>({name,phrases:[...Object.keys(h.openers||{}).map(p=>'פותח/ת ב: '+p),...Object.keys(h.grams||{})].slice(0,16)}))
    .filter(h=>h.phrases.length);
}
// עדכון התיקייה בהרגלים מעבודה שהסתיימה. מחזיר את רשימת התיקיות החדשה, או null אם אין מה לעדכן
export function foldersWithHabits(settings,folderId,paras){
  if(!folderId)return null;
  const folders=(settings&&settings.folders)||[];
  const f=folders.find(x=>x.id===folderId);if(!f)return null;
  const add=habitsOf(paras);if(!Object.keys(add).length)return null;
  return folders.map(x=>x.id===folderId?{...x,habits:mergeHabits(x.habits,add)}:x);
}
