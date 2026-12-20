// "ללמד" (Ctrl+5): תיקון מילה בכל התמליל הפתוח. כולל מילים שכבר מסומנות (חשודות/תוקנו אוטומטית),
// כי בדיוק אותן היא בוחרת כשהיא מתקנת. אם הסימון שלה עצמו לא נמצא בחיפוש (צירוף שחוצה סימונים), מתקנים אותו ישירות.
import {tokens,ctxMatch} from './learn.js';
import {PFX_SRC,normRule,prefixOk,isPrefix} from './prefix.js';
const W='א-תA-Za-z0-9';
const ISO='[\u2066-\u2069]*';
const SP='[\\s\u00a0\u200e\u200f\u2066-\u2069]+';
// רווחים (גם קשיחים וסימוני כיווניות) לא משנים: "מיליון 200" מתאים גם ל"מיליון\u00a0200"
export const normSpace=s=>String(s||'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[\s\u00a0]+/g,' ').trim();
const esc=s=>normSpace(s).split(' ').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join(SP);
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
  wrong=normSpace(wrong);let n=0;
  // המקום שהיא סימנה: מתקנים אותו ישירות, בלי תלות בחלוקת הטקסט לצמתים או בסימונים שחוצים אותו
  // בחירה בעכבר כוללת לפעמים רווח בסוף או בהתחלה: לא מוחקים אותו
  if(savedRange&&!savedRange.collapsed){
    const ws=/[\s\u00a0]/;
    const ec=savedRange.endContainer;while(ec.nodeType===3&&savedRange.endOffset>0&&ws.test(ec.data[savedRange.endOffset-1]))savedRange.setEnd(ec,savedRange.endOffset-1);
    const sc=savedRange.startContainer;while(sc.nodeType===3&&savedRange.startOffset<sc.data.length&&ws.test(sc.data[savedRange.startOffset]))savedRange.setStart(sc,savedRange.startOffset+1);
  }
  if(savedRange&&!savedRange.collapsed&&root.contains(savedRange.commonAncestorContainer)
     &&normSpace(savedRange.toString())===wrong){
    const anc=savedRange.commonAncestorContainer;const mk=(anc.nodeType===3?anc.parentElement:anc).closest('mark');
    if(mk&&root.contains(mk)&&normSpace(mk.textContent)===wrong)mk.replaceWith(spf(right));
    else{savedRange.deleteContents();savedRange.insertNode(spf(right));}
    n++;
    root.querySelectorAll('mark:empty').forEach(m=>m.remove());
  }
  // התיקון חל גם על המילה עם תחילית (ירייה ← בירייה, לירייה), והתחילית נשמרת
  const nr=normRule(wrong,right),bw=nr.wrong,br=nr.right;
  const re=new RegExp('(?<!['+W+'])'+ISO+'('+PFX_SRC+')'+esc(bw)+ISO+'(?!['+W+'])','g');
  root.querySelectorAll('p').forEach(p=>{
    p.normalize();
    nodesOf(p).forEach(node=>{
      const s=node.data;const inMark=node.parentElement&&node.parentElement.closest('mark');
      const hits=[],hitLen={};let m;re.lastIndex=0;
      const hitR={};
      while((m=re.exec(s))){
        if(m[1]&&!prefixOk(m[1],bw))continue;
        if(key&&!ctxMatch(key,before(p,node,m.index),after(p,node,m.index+m[0].length)))continue;
        hits.push(m.index);hitLen[m.index]=m[0].length;hitR[m.index]=m[1]+br;
      }
      if(!hits.length)return;
      if(inMark){
        // מילה שכבר מסומנת: מחליפים את כל הסימון רק אם הוא בדיוק המילה
        const pf=normSpace(inMark.textContent);const mp=pf.endsWith(bw)?pf.slice(0,pf.length-bw.length):null;
        if(pf===wrong){inMark.replaceWith(spf(right));n++;}else if(mp!=null&&isPrefix(mp)){inMark.replaceWith(spf(mp+br));n++;}
        return;
      }
      const frag=document.createDocumentFragment();let last=0;
      hits.forEach(i=>{frag.appendChild(document.createTextNode(s.slice(last,i)));frag.appendChild(spf(hitR[i]));last=i+hitLen[i];n++;});
      frag.appendChild(document.createTextNode(s.slice(last)));node.parentNode.replaceChild(frag,node);
    });
  });
  return n;
}
