// תמונת מצב של הזיהוי החכם: מי שויך לכל פסקה ברגע שהזיהוי הוחל (לפני התיקונים שלך).
// נשמרת בקטן (מזהה קצר של תחילת הפסקה + מספר דובר), כדי למדוד דיוק ולמוד מתיקונים גם בעבודה שלא הסתיימה.
// הפורמט: {n:[שמות], a:[[hash, מספר דובר, אורך במילים, 1 אם נקבע ידנית/אומת]]}
import {normW} from './recorderSheet.js';

export const keyOf=t=>normW(t).slice(0,4).join(' ');
export function hashOf(t){
  const s=keyOf(t);if(!s)return '';
  let h=5381;for(let i=0;i<s.length;i++)h=((h*33)^s.charCodeAt(i))>>>0;
  return h.toString(36);
}
// items: [{name,text,fixed}]
export function buildSnap(items){
  const n=[];const a=[];
  items.forEach(it=>{
    const h=hashOf(it.text);if(!h||!it.name)return;
    let i=n.indexOf(it.name);if(i<0){i=n.length;n.push(it.name);}
    a.push([h,i,Math.min(99,normW(it.text).length),it.fixed?1:0]);
  });
  return {n,a,at:new Date().toISOString()};
}
// מזווגת פסקאות סופיות [{speaker,text}] לתמונת המצב, לפי סדר וחלון קצר. מחזירה [{was,now,len,turn,fixed,text}]
export function pairSnap(snap,paras){
  if(!snap||!snap.a||!snap.a.length)return [];
  const ps=paras.filter(p=>p.speaker&&p.text&&String(p.text).trim());
  const hs=ps.map(p=>hashOf(p.text));
  const out=[];let at=0;
  snap.a.forEach(([h,si,len,fixed])=>{
    let q=-1;for(let x=at,seen=0;x<ps.length&&seen<6;x++){if(hs[x]===h){q=x;break;}if(!ps[x].cont)seen++;}
    if(q<0)return;at=q+1;
    out.push({was:snap.n[si],now:String(ps[q].speaker).trim(),len,fixed:!!fixed,turn:q>0&&String(ps[q-1].speaker||'').trim()!==String(ps[q].speaker).trim(),text:ps[q].text});
  });
  return out;
}
