// תמונת מצב של הזיהוי החכם: מי שויך לכל פסקה ברגע שהזיהוי הוחל (לפני התיקונים שלך).
// נשמרת בקטן (מזהה קצר של תחילת הפסקה + מספר דובר), כדי למדוד דיוק ולמוד מתיקונים גם בעבודה שלא הסתיימה.
// הפורמט: {n:[שמות], a:[[hash, מספר דובר, אורך במילים, 1 אם נקבע ידנית/אומת]]}
import {normW} from './recorderSheet.js';

export const keyOf=t=>normW(t).slice(0,4).join(' ');
export function hashOf(t){return hashKey(keyOf(t));}
export function hashKey(s){
  if(!s)return '';
  let h=5381;for(let i=0;i<s.length;i++)h=((h*33)^s.charCodeAt(i))>>>0;
  return h.toString(36);
}
// items: [{name,text,fixed}]
export function buildSnap(items,opt){
  const n=[];const a=[];const labs=[];
  items.forEach(it=>{
    const h=hashOf(it.text);if(!h||!it.name)return;
    let i=n.indexOf(it.name);if(i<0){i=n.length;n.push(it.name);}
    const row=[h,i,Math.min(99,normW(it.text).length),it.fixed?1:0,it.cat||0];
    if(opt&&opt.keepWhy){row.push(String(it.why||'').slice(0,120));let l=labs.indexOf(it.from||'');if(l<0){l=labs.length;labs.push(it.from||'');}row.push(l);row.push(it.t==null?-1:Math.round(it.t));}
    a.push(row);
  });
  return {n,a,...(opt&&opt.keepWhy?{l:labs}:{}),at:new Date().toISOString()};
}
// כל רצפי 4 המילים בפסקה (לכל מקום בה), ולרצפים קצרים יותר רק מתחילת הפסקה. פסקה סופית מאחדת לעיתים כמה שורות גולמיות
function shingles(text){
  const w=normW(text),set=new Set();
  for(let i=0;i+4<=w.length;i++)set.add(hashKey(w.slice(i,i+4).join(' ')));
  for(let n=1;n<4&&n<=w.length;n++)set.add(hashKey(w.slice(0,n).join(' ')));
  return set;
}
// מזווגת פסקאות סופיות [{speaker,text}] לתמונת המצב, לפי סדר וחלון קצר (שורה גולמית יכולה להימצא גם באמצע פסקה סופית מאוחדת).
// מחזירה [{was,now,len,turn,fixed,cat,text}]
export function pairSnap(snap,paras){
  if(!snap||!snap.a||!snap.a.length)return [];
  const ps=paras.filter(p=>p.speaker&&p.text&&String(p.text).trim());
  const sh=ps.map(p=>shingles(p.text));
  const out=[];let at=0;
  snap.a.forEach(([h,si,len,fixed,cat,why,li,tm],k)=>{
    let q=-1;for(let x=at,seen=0;x<ps.length&&seen<8;x++){if(sh[x].has(h)){q=x;break;}if(!ps[x].cont)seen++;}
    if(q<0)return;at=q;   // אותה פסקה יכולה להכיל עוד שורות גולמיות
    out.push({k,was:snap.n[si],now:String(ps[q].speaker).trim(),len,fixed:!!fixed,cat:cat||0,why:why||'',lab:snap.l&&li!=null?snap.l[li]:'',t:tm,q,prevSp:q>0?String(ps[q-1].speaker||'').trim():'',nextSp:q+1<ps.length?String(ps[q+1].speaker||'').trim():'',turn:q>0&&String(ps[q-1].speaker||'').trim()!==String(ps[q].speaker).trim(),text:ps[q].text});
  });
  return out;
}
