// בדיקת שגיאות כתיב עם Claude: שולחים את הפסקאות בחלקים, ומקבלים רשימת תיקונים לאישור
// (באותו מבנה של "החלת הכללים", כדי להציג ולהחיל באותו חלון)
import {textNodes} from './applyRules.js';
import {postJson} from './postJson.js';
import {assessSpellProposal,inAnnotation} from './fidelityV2/spellPolicy.js';

const CHUNK=150,PARALLEL=3;
const isHead=p=>/\b(h1|h2|h3|tagline)\b/.test(p.className);
export async function checkSpelling(root,{ctx,names,genders,ok,taught,onProgress}={}){
  const ps=[...root.querySelectorAll('p')];
  const lines=[];
  ps.forEach((p,i)=>{if(isHead(p))return;const t=bodyText(p);if(t.length>1){const sp=p.querySelector('b.sp');lines.push({i,text:t,sp:sp?sp.textContent.replace(/:\s*$/,''):''});}});
  const fixes=[];const usage={in:0,out:0};
  // החלקים בלתי תלויים זה בזה, ולכן כמה קריאות במקביל: בקובץ של 6.5 שעות זה 60 קריאות, ובזה הזמן יורד פי 3
  const chunks=[];for(let a=0;a<lines.length;a+=CHUNK)chunks.push(lines.slice(a,a+CHUNK));
  const out=new Array(chunks.length);let next=0,done=0;
  const worker=async()=>{
    while(next<chunks.length){
      const k=next++;
      out[k]=await postJson('/api/spell',{lines:chunks[k],ctx,names,genders,ok,taught});
      done++;onProgress&&onProgress(Math.min(done*CHUNK,lines.length),lines.length);
    }
  };
  onProgress&&onProgress(0,lines.length);
  await Promise.all(Array.from({length:Math.min(PARALLEL,chunks.length)},worker));
  out.forEach(j=>{
    (j.fixes||[]).forEach(f=>{if(!(ok||[]).includes(String(f.wrong||'').trim()))fixes.push(f);});
    if(j.usage){usage.in+=j.usage.in||0;usage.out+=j.usage.out||0;}
  });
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
    const p=ps[f.i],policy=assessSpellProposal(f.wrong,f.right);if(!p||!policy)return;
    const re=new RegExp('(?<![א-תA-Za-z0-9])'+esc(f.wrong.trim())+'(?![א-תA-Za-z0-9])','g');
    // אין לשנות סימונים קיימים או לבחור מופע שרירותי כשאותו ביטוי מופיע כמה פעמים.
    if([...bodyText(p).matchAll(re)].length!==1)return;
    for(const n of textNodes(p)){
      re.lastIndex=0;const m=re.exec(n.data);if(!m||inAnnotation(n.data,m.index,m[0].length))continue;
      if(inAnnotation(bodyText(p),bodyText(p).search(re),m[0].length))continue;
      const list=byNode.get(n)||[];
      if(list.some(x=>!(m.index+m[0].length<=x.a||m.index>=x.b)))break;
      const c={id:++id,kind:'sp',before:m[0],after:f.right.trim(),why:f.why||'',line:f.i+1,...policy,
        left:n.data.slice(Math.max(0,m.index-30),m.index),right:n.data.slice(m.index+m[0].length,m.index+m[0].length+30)};
      list.push({a:m.index,b:m.index+m[0].length,c});byNode.set(n,list);changes.push(c);break;
    }
  });
  const nodes=[];
  byNode.forEach((list,node)=>{
    list.sort((x,y)=>x.a-y.a);const segs=[];let pos=0;
    list.forEach(({a,b,c})=>{segs.push({lit:node.data.slice(pos,a)});segs.push({id:c.id,kind:'sp',text:c.after,before:c.before});pos=b;});
    segs.push({lit:node.data.slice(pos)});nodes.push({node,segs,original:node.data});
  });
  changes.sort((x,y)=>x.line-y.line);
  return {nodes,changes};
}
