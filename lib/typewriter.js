'use client';
/* קו כתיבה גם במסך הסקירה: העמוד נגלל כך שהשורה של הסמן עומדת בגובה קבוע */
export function caretTop(root){
  const sel=getSelection();if(!sel.rangeCount||!root.contains(sel.anchorNode))return null;
  const r=sel.getRangeAt(0).cloneRange();r.collapse(true);
  let rc=[...r.getClientRects()].pop();if(rc&&rc.height)return rc.top;
  const n=r.startContainer,o=r.startOffset;
  if(n.nodeType===3){const q=document.createRange();
    if(o>0){q.setStart(n,o-1);q.setEnd(n,o);rc=[...q.getClientRects()].pop();if(rc&&rc.height)return rc.top;}
    if(o<n.length){q.setStart(n,o);q.setEnd(n,o+1);rc=q.getClientRects()[0];if(rc&&rc.height)return rc.top;}}
  const el=n.nodeType===1?n:n.parentNode;return el&&el.getBoundingClientRect?el.getBoundingClientRect().top:null;
}
// גלילת החלון עצמו (מסך הסקירה)
export function followCaretWindow(root,pct){
  if(!pct)return;
  requestAnimationFrame(()=>{
    const y=caretTop(root);if(y==null)return;
    const d=y-window.innerHeight*pct/100;
    if(Math.abs(d)>8)window.scrollBy({top:d});
  });
}
