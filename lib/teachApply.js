// "ללמד" (Ctrl+5): תיקון מילה בכל התמליל הפתוח. כולל מילים שכבר מסומנות (חשודות/תוקנו אוטומטית),
// כי בדיוק אותן היא בוחרת כשהיא מתקנת. אם הסימון שלה עצמו לא נמצא בחיפוש (צירוף שחוצה סימונים), מתקנים אותו ישירות.
import {tokens,ctxMatch} from './learn.js';
const W='א-תA-Za-z0-9';
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const SKIP='b.sp,span.tm,mark.spf';
function nodesOf(p){
  const out=[];const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
  for(let n=w.nextNode();n;n=w.nextNode()){
    const el=n.parentElement;if(!n.data.trim()||(el&&el.closest(SKIP)))continue;
    out.push(n);
  }
  return out;
}
function before(p,n,idx){const r=document.createRange();r.setStart(p,0);r.setEnd(n,idx);return tokens(r.toString()).slice(-5);}
function after(p,n,idx){const r=document.createRange();r.setStart(n,idx);r.setEnd(p,p.childNodes.length);return tokens(r.toString()).slice(0,5);}
const spf=right=>{const mk=document.createElement('mark');mk.className='spf';mk.textContent=right;return mk;};

export function applyTeach(root,wrong,right,key,savedRange){
  const re=new RegExp('(?<!['+W+'])'+esc(wrong)+'(?!['+W+'])','g');let n=0;
  root.querySelectorAll('p').forEach(p=>{
    p.normalize();
    nodesOf(p).forEach(node=>{
      const s=node.data;const inMark=node.parentElement&&node.parentElement.closest('mark');
      const hits=[];let m;re.lastIndex=0;
      while((m=re.exec(s))){
        if(key&&!ctxMatch(key,before(p,node,m.index),after(p,node,m.index+m[0].length)))continue;
        hits.push(m.index);
      }
      if(!hits.length)return;
      if(inMark){
        // מילה שכבר מסומנת: מחליפים את כל הסימון רק אם הוא בדיוק המילה
        if(s.trim()===wrong&&inMark.textContent.trim()===wrong){inMark.replaceWith(spf(right));n++;}
        return;
      }
      const frag=document.createDocumentFragment();let last=0;
      hits.forEach(i=>{frag.appendChild(document.createTextNode(s.slice(last,i)));frag.appendChild(spf(right));last=i+wrong.length;n++;});
      frag.appendChild(document.createTextNode(s.slice(last)));node.parentNode.replaceChild(frag,node);
    });
  });
  // הסימון שלה עצמה לא נמצא (למשל חוצה כמה סימונים): מחליפים אותו ישירות
  if(!n&&savedRange&&!savedRange.collapsed&&root.contains(savedRange.commonAncestorContainer)
     &&savedRange.toString().replace(/\s+/g,' ').trim()===wrong){
    savedRange.deleteContents();savedRange.insertNode(spf(right));n++;
  }
  return n;
}
