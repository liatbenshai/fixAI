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
export const cleanHtml=h=>h.replace(/ data-n="\d*"/g,'').replace(/ data-num="[^"]*"/g,'').replace(/ class="now"/g,'').replace(/ cur"/g,'"').replace(/ class="cur"/g,'').replace(/ data-vchg="[^"]*"/g,'');

/* ---------- עזרים לעריכה ---------- */
export function paraOf(node,root){
  while(node&&node!==root){if(node.nodeName==='P')return node;node=node.parentNode;}
  return null;
}
export function spOf(p){return p.querySelector('b.sp');}
// לכל פסקה, הפסקה שנושאת את שם הדובר שלה: היא עצמה, או הפסקה שהיא ממשיכה (פסקת טקסט בלי שם דובר שבאה אחרי דובר).
// כותרת והערה לא ממשיכות אף אחד ולא מפסיקות את הדובר. מעבר אחד על העורך. מחזיר Map(פסקה -> פסקה עם השם)
export function speakerHeads(root){
  const m=new Map();let cur=null;
  if(!root)return m;
  root.querySelectorAll('p').forEach(p=>{
    if(spOf(p)){cur=p;m.set(p,p);return;}
    if(cur&&!/\b(h1|h2|h3|tagline|note)\b/.test(p.className)&&(p.textContent||'').trim())m.set(p,cur);
  });
  return m;
}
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
// manual: הדובר נקבע ידנית (קוד, בחירה, שם). הסימון נשמר ו"זיהוי דוברים מחדש" לא דורס אותו, אלא משתמש בו כעוגן
// verified: ודאי (המתמללת מזהה את הקול). גובר על כל החלטה של המערכת: כל פעולה אוטומטית (זיהוי חכם, זיהוי מחדש, כללים) מדלגת עליו.
// רק בחירה ידנית אחרת של המתמללת (manual בלי verified) משנה פסקה מאומתת, והיא מורידה את האימות.
export const VERIFIED_TITLE='דובר מאומת: סומן בוודאות, המערכת לא תשנה אותו';
export const isVerified=p=>!!(p&&p.dataset&&p.dataset.spver);
export function setVerified(p,on){
  if(on){setUnsure(p,false);p.dataset.spver='1';p.dataset.spman='1';p.removeAttribute('data-spchk');p.title=VERIFIED_TITLE;}
  else if(p.dataset.spver){p.removeAttribute('data-spver');if(p.title===VERIFIED_TITLE)p.removeAttribute('title');}
}
// unsure: המתמללת לא בטוחה מי הדובר בפסקה הזו. מצב נפרד ממאומת: הדובר שבפסקה הוא ההערכה הכי טובה, אבל היא פתוחה לבדיקה.
// לא עוגן: אינו ידני ואינו מאומת, ולכן זיהוי חכם או זיהוי מחדש יכולים לשנות אותו (והסימון נשאר עד שהמתמללת מחליטה).
// בחירה ידנית של דובר בפסקה, או אימות, מורידים את הסימון.
export const UNSURE_TITLE='דובר לא בטוח: ההערכה הכי טובה, פתוחה לבדיקה. ב-⋯ של הדובר אפשר לשנות או לאשר את כל הלא-בטוחים בבת אחת';
export const isUnsure=p=>!!(p&&p.dataset&&p.dataset.spun);
export function setUnsure(p,on){
  if(on){setVerified(p,false);p.removeAttribute('data-spman');p.removeAttribute('data-spchk');p.dataset.spun='1';p.title=UNSURE_TITLE;}
  else if(p.dataset.spun){p.removeAttribute('data-spun');if(p.title===UNSURE_TITLE)p.removeAttribute('title');}
}
export function setSpeakerOn(p,sp,manual,verified){
  if(p.dataset.spver&&!manual&&!verified)return false;
  if(manual&&!verified)setVerified(p,false);
  if(manual||verified)setUnsure(p,false);
  if(manual)p.dataset.spman='1';
  const old=spOf(p);if(old)old.remove();
  if(p.dataset.spchk){p.removeAttribute('data-spchk');p.removeAttribute('title');}   // דובר שנבחר ידנית: הסימון לבדיקה כבר לא רלוונטי
  p.classList.remove('tagline','h1','h2','h3');
  if(sp){
    const b=document.createElement('b');
    b.className='sp';b.contentEditable='false';b.style.color=sp.color||'';b.textContent=sp.name+':';
    p.insertBefore(b,p.firstChild);
  }
  tidyLead(p);
  if(verified)setVerified(p,true);
  return true;
}


/* ---------- שמירת מקום העבודה סביב פעולה שמחליפה טקסט (פופאפים של תיקון/למידה) ----------
   captureView לפני הפעולה, restoreView אחריה: הגלילה, הפסקה והסמן/הסימון נשארים במקום, וההקלטה לא מאבדת את המקום */
export function captureView(ed,pg){
  const v={top:pg?pg.scrollTop:0,pi:-1,a:0,b:0,len:0};
  const sel=getSelection();
  if(sel.rangeCount&&ed.contains(sel.anchorNode)){
    const r=sel.getRangeAt(0);const p=paraOf(r.startContainer,ed);
    if(p){
      v.pi=[...ed.querySelectorAll('p')].indexOf(p);v.len=p.textContent.length;
      const m=document.createRange();m.setStart(p,0);
      try{m.setEnd(r.startContainer,r.startOffset);v.a=m.toString().length;m.setEnd(r.endContainer,r.endOffset);v.b=m.toString().length;}catch(e){v.b=v.a;}
    }
  }
  return v;
}
function selectOffsets(p,a,b){
  const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n,pos=0,sN=null,sO=0,eN=null,eO=0;
  while((n=w.nextNode())){
    const L=n.data.length;
    if(!sN&&a<=pos+L){sN=n;sO=a-pos;}
    if(!eN&&b<=pos+L){eN=n;eO=b-pos;}
    pos+=L;
  }
  if(!sN)return false;
  if(!eN){eN=sN;eO=sO;}
  const r=document.createRange();r.setStart(sN,Math.max(0,sO));r.setEnd(eN,Math.max(0,eO));
  const s=getSelection();s.removeAllRanges();s.addRange(r);return true;
}
export function restoreView(ed,pg,v){
  if(!v)return;
  ed.focus({preventScroll:true});
  if(v.pi>=0){
    const p=ed.querySelectorAll('p')[v.pi];
    if(p){selectOffsets(p,v.a,v.b);}
  }
  if(pg){pg.scrollTop=v.top;requestAnimationFrame(()=>{pg.scrollTop=v.top;});}
}
