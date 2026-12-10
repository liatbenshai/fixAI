// בדיקת שגיאות כתיב עם Claude: שולחים את הפסקאות בחלקים, ומקבלים רשימת תיקונים לאישור
// (באותו מבנה של "החלת הכללים", כדי להציג ולהחיל באותו חלון)
import {textNodes} from './applyRules.js';

const CHUNK=150;
const isHead=p=>/\b(h1|h2|h3|tagline)\b/.test(p.className);
export async function checkSpelling(root,{ctx,names,ok,taught,onProgress}={}){
  const ps=[...root.querySelectorAll('p')];
  const lines=[];
  ps.forEach((p,i)=>{if(isHead(p))return;const t=bodyText(p);if(t.length>1)lines.push({i,text:t});});
  const fixes=[];const usage={in:0,out:0};
  for(let a=0;a<lines.length;a+=CHUNK){
    onProgress&&onProgress(Math.min(a+CHUNK,lines.length),lines.length);
    const res=await fetch('/api/spell',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lines:lines.slice(a,a+CHUNK),ctx,names,ok,taught})});
    let j={};try{j=await res.json();}catch(e){}
    if(!res.ok)throw new Error(j.error||('שגיאה בשרת ('+res.status+')'));
    (j.fixes||[]).forEach(f=>{if(!(ok||[]).includes(String(f.wrong||'').trim()))fixes.push(f);});
    if(j.usage){usage.in+=j.usage.in||0;usage.out+=j.usage.out||0;}
  }
  return {plan:planFixes(ps,fixes),usage};
}
// הטקסט של הפסקה בלי שם הדובר ונקודות הזמן (כולל מילים מסומנות)
function bodyText(p){
  const c=p.cloneNode(true);c.querySelectorAll('b.sp,span.tm').forEach(x=>x.remove());
  return c.textContent.replace(/[\s\u00a0]+/g,' ').trim();
}
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// ממקם כל תיקון בצומת הטקסט שלו בפסקה. תיקון שלא נמצא כמו שנכתב (או שלא משנה כלום) לא נכנס
export function planFixes(ps,fixes){
  const byNode=new Map();let id=0;const changes=[];
  fixes.forEach(f=>{
    const p=ps[f.i];if(!p||!f.wrong||!f.right||f.wrong===f.right)return;
    const re=new RegExp('(?<![א-תA-Za-z0-9])'+esc(f.wrong.trim())+'(?![א-תA-Za-z0-9])');
    // המילה בתוך סימון "חשוד" (רק סימון, הטקסט לא שונה): מורידים את הסימון בפסקה כדי שאפשר יהיה לתקן
    if(!textNodes(p).some(n=>re.test(n.data))&&re.test(bodyText(p))){
      p.querySelectorAll('mark.lrn-f').forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));p.normalize();
    }
    for(const n of textNodes(p)){
      const m=re.exec(n.data);if(!m)continue;
      const list=byNode.get(n)||[];
      if(list.some(x=>!(m.index+m[0].length<=x.a||m.index>=x.b)))break;
      const c={id:++id,kind:'sp',before:m[0],after:f.right.trim(),why:f.why||'',line:f.i+1,
        left:n.data.slice(Math.max(0,m.index-30),m.index),right:n.data.slice(m.index+m[0].length,m.index+m[0].length+30)};
      list.push({a:m.index,b:m.index+m[0].length,c});byNode.set(n,list);changes.push(c);break;
    }
  });
  const nodes=[];
  byNode.forEach((list,node)=>{
    list.sort((x,y)=>x.a-y.a);const segs=[];let pos=0;
    list.forEach(({a,b,c})=>{segs.push({lit:node.data.slice(pos,a)});segs.push({id:c.id,kind:'sp',text:c.after,before:c.before});pos=b;});
    segs.push({lit:node.data.slice(pos)});nodes.push({node,segs});
  });
  changes.sort((x,y)=>x.line-y.line);
  return {nodes,changes};
}
