'use client';
/* חיפוש והחלפה בתמליל, כמו Ctrl+H בוורד.
   מחפשים בטקסט של כל פסקה (בלי שם הדובר ובלי נקודות זמן), גם כשהמילה מפוצלת בין כמה קטעים (סימונים). */
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const L='א-תA-Za-z0-9';
// גרשיים ומירכאות נחשבים אותו דבר: עו"ד = עו״ד
const loose=s=>esc(s).replace(/["״]/g,'["״]').replace(/['׳]/g,"['׳]").replace(/\s+/g,'[\\s\\u00a0]+');

function paraNodes(p){
  const out=[];let pos=0;
  const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT,{acceptNode:t=>t.parentNode.closest('b.sp,span.tm')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  for(let t=w.nextNode();t;t=w.nextNode()){out.push({t,a:pos});pos+=t.data.length;}
  return {nodes:out,text:out.map(x=>x.t.data).join('')};
}
function pointAt(nodes,off,end){
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i],len=n.t.data.length;
    if(off<n.a+len||(end&&off===n.a+len)||i===nodes.length-1)return [n.t,Math.min(len,Math.max(0,off-n.a))];
  }
  return null;
}
export function findAll(root,q,opt={}){
  if(!root||!q)return [];
  let src=loose(q);
  if(opt.whole)src='(?<!['+L+'])'+src+'(?!['+L+'])';
  let re;try{re=new RegExp(src,opt.matchCase?'g':'gi');}catch(e){return [];}
  const out=[];
  root.querySelectorAll('p').forEach(p=>{
    const {nodes,text}=paraNodes(p);if(!text)return;
    re.lastIndex=0;let m;
    while((m=re.exec(text))){
      if(!m[0].length){re.lastIndex++;continue;}
      const s=pointAt(nodes,m.index,false),e=pointAt(nodes,m.index+m[0].length,true);
      if(!s||!e)continue;
      const r=document.createRange();r.setStart(s[0],s[1]);r.setEnd(e[0],e[1]);
      out.push(r);
    }
  });
  return out;
}
// החלפה של טווח אחד בטקסט (בלי לשבור את שאר הפסקה)
export function replaceRange(r,text){
  r.deleteContents();
  if(text){const t=document.createTextNode(text);r.insertNode(t);}
  const p=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentNode;
  const para=p&&p.closest?p.closest('p'):null;if(para)para.normalize();
}
// סימון כל התוצאות בצבע, בלי לגעת בתמליל (CSS Custom Highlight API)
export function paint(ranges,cur){
  if(typeof CSS==='undefined'||!CSS.highlights)return;
  CSS.highlights.delete('fr-all');CSS.highlights.delete('fr-cur');
  if(!ranges||!ranges.length)return;
  // לא עם פיזור (...ranges): ב-100,000 תוצאות ומעלה (למשל האות "ה" בתמליל של שעות) זה נופל על "Maximum call stack"
  const all=new Highlight();ranges.forEach(r=>all.add(r));
  CSS.highlights.set('fr-all',all);
  if(cur>=0&&ranges[cur])CSS.highlights.set('fr-cur',new Highlight(ranges[cur]));
}
export function clearPaint(){if(typeof CSS!=='undefined'&&CSS.highlights){CSS.highlights.delete('fr-all');CSS.highlights.delete('fr-cur');}}
