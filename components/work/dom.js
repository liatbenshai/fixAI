'use client';
/* עזרים לעורך התמליל: פסקאות, שם הדובר, מיקום הסמן. בלי מצב (state), רק DOM */

// מספרי השורות: נכתבים ב-data-n ולא במונה של CSS, כי המונה מאט כל הקשה בתמליל של כמה שעות
export function renumber(root){
  if(!root)return;let n=0;
  for(let el=root.firstElementChild;el;el=el.nextElementSibling){
    if(el.nodeName!=='P')continue;const v=String(++n);
    if(el.getAttribute('data-n')!==v)el.setAttribute('data-n',v);
  }
}
export const cleanHtml=h=>h.replace(/ data-n="\d*"/g,'').replace(/ class="now"/g,'').replace(/ cur"/g,'"').replace(/ class="cur"/g,'');

/* ---------- עזרים לעריכה ---------- */
export function paraOf(node,root){
  while(node&&node!==root){if(node.nodeName==='P')return node;node=node.parentNode;}
  return null;
}
export function spOf(p){return p.querySelector('b.sp');}
export function textBefore(p,container,offset){
  const r=document.createRange();r.selectNodeContents(p);r.setEnd(container,offset);
  const s=r.toString(),b=spOf(p);
  return b&&s.startsWith(b.textContent)?s.slice(b.textContent.length):s;
}
export function textAfter(p,container,offset){
  const r=document.createRange();r.selectNodeContents(p);r.setStart(container,offset);return r.toString();
}
export function bodyText(p){const b=spOf(p);const s=p.textContent;return b?s.slice(b.textContent.length):s;}
// מנקה רווחים בתחילת הפסקה (שם הדובר עומד בעמודה משלו, כך שאין צורך ברווח)
export function tidyLead(p){
  p.normalize();
  const b=spOf(p);
  let n=b?b.nextSibling:p.firstChild;
  while(n){
    if(n.nodeType===3){
      const t=n.data.replace(/^[\s ]+/,'');
      if(t){n.data=t;break;}
      const nx=n.nextSibling;n.remove();n=nx;continue;
    }
    break;
  }
  p.normalize();
}
export function caretToStart(p){
  const b=spOf(p);
  const n=b?b.nextSibling:p.firstChild;
  const r=document.createRange();
  if(n&&n.nodeType===3&&(n.data.length||n.nextSibling))r.setStart(n,0);
  else{
    // פסקה בלי טקסט: הסמן נכנס לפני <br>, אחרת הדפדפן מקפיץ אותו לפסקה הקודמת
    let br=[...p.childNodes].find(x=>x.nodeName==='BR');
    if(!br){br=document.createElement('br');p.appendChild(br);}
    r.setStart(p,[...p.childNodes].indexOf(br));
  }
  r.collapse(true);
  const s=getSelection();s.removeAllRanges();s.addRange(r);
}
// מאחד רווחים כפולים שנוצרו בחיבור פסקאות
export function tidyInner(p){
  p.normalize();
  const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n,prevSpace=false;
  while((n=w.nextNode())){
    let t=n.data.replace(/[  ]{2,}/g,' ');
    if(prevSpace)t=t.replace(/^ /,'');
    n.data=t;if(t)prevSpace=/ $/.test(t);
  }
}
// כמה תווים יש מתחילת הפסקה עד הסמן (כולל שם הדובר)
export function caretOffsetIn(p){
  const sel=getSelection();if(!sel.rangeCount)return 0;
  const r=document.createRange();r.setStart(p,0);
  try{r.setEnd(sel.getRangeAt(0).startContainer,sel.getRangeAt(0).startOffset);}catch(e){return 0;}
  return r.toString().length;
}
// מציב את הסמן אחרי k תווים מתחילת הפסקה (כולל שם הדובר)
export function caretAtOffset(p,k){
  const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n,left=k,last=null;
  while((n=w.nextNode())){
    last=n;
    if(left<=n.data.length&&!(n.parentNode&&n.parentNode.classList&&n.parentNode.classList.contains('sp'))){
      const r=document.createRange();r.setStart(n,Math.max(0,left));r.collapse(true);
      const s=getSelection();s.removeAllRanges();s.addRange(r);return;
    }
    left-=n.data.length;
  }
  if(last){const r=document.createRange();r.setStart(last,last.data.length);r.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(r);}
}
export function setSpeakerOn(p,sp){
  const old=spOf(p);if(old)old.remove();
  if(p.dataset.spchk){p.removeAttribute('data-spchk');p.removeAttribute('title');}   // דובר שנבחר ידנית: הסימון לבדיקה כבר לא רלוונטי
  p.classList.remove('tagline','h1','h2','h3');
  if(sp){
    const b=document.createElement('b');
    b.className='sp';b.contentEditable='false';b.style.color=sp.color||'';b.textContent=sp.name+':';
    p.insertBefore(b,p.firstChild);
  }
  tidyLead(p);
}

