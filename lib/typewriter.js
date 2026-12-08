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
// גלילת המכל שנגלל בפועל (התצוגה המקדימה עצמה, או החלון)
function scroller(el){
  for(let e=el;e&&e!==document.body;e=e.parentElement){
    const st=getComputedStyle(e);
    if(/(auto|scroll)/.test(st.overflowY)&&e.scrollHeight>e.clientHeight+2)return e;
  }
  return null;
}
export function followCaretWindow(root,pct){
  if(!pct)return;
  requestAnimationFrame(()=>{
    const y=caretTop(root);if(y==null)return;
    const sc=scroller(root);
    if(sc){
      const b=sc.getBoundingClientRect();
      const top=Math.max(b.top,0),bot=Math.min(b.bottom,window.innerHeight);
      const d=y-(top+(bot-top)*pct/100);
      if(Math.abs(d)>8)sc.scrollTop+=d;
      return;
    }
    const d=y-window.innerHeight*pct/100;
    if(Math.abs(d)>8)window.scrollBy({top:d});
  });
}
