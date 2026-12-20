'use client';
// דובר מאומת: סימון ודאי של פסקאות שגובר על כל החלטה של המערכת, והסרת האימות.
// הועבר מ-WorkScreen.js בלי שינוי התנהגות. הסימון עצמו ב-components/work/dom.js (setVerified, isVerified).
import {paraOf,setSpeakerOn,setVerified,isVerified} from '../dom.js';

export function useVerify({ed,selRange,lastCaret,spRef,snapSp,recount,dirty,setMsg}){
  // פסקאות היעד של אימות: הפסקאות המסומנות, ואם אין סימון, הפסקה של הסמן
  function verTargets(){
    const r=selRange.current&&ed.current.contains(selRange.current.commonAncestorContainer)?selRange.current:lastCaret.current;
    if(!r||!ed.current.contains(r.commonAncestorContainer))return [];
    return [...ed.current.querySelectorAll('p')].filter(p=>!/\b(h1|h2|h3|tagline)\b/.test(p.className)&&(r.collapsed?p===paraOf(r.startContainer,ed.current):r.intersectsNode(p)));
  }
  function verifyFor(i){
    const sp=spRef.current[i];const ps=verTargets();
    if(!sp||!ps.length){setMsg('קודם מסמנים בתמליל את הפסקאות (או מעמידים את הסמן בפסקה), ואז בוחרים "אימות".');return;}
    snapSp(`אימות ${ps.length} פסקאות ל${sp.name}`);
    ps.forEach(p=>setSpeakerOn(p,sp,true,true));
    recount();dirty();setMsg(`${ps.length} פסקאות סומנו כ"${sp.name}" מאומת ✔. המערכת לא תשנה אותן, והן ישמשו עוגן לשאר הפסקאות. אפשר לבטל בכרטיס הדוברים.`);
  }
  function unverify(ps,what){
    ps=ps.filter(isVerified);if(!ps.length){setMsg('אין כאן פסקאות מאומתות.');return;}
    snapSp('הסרת אימות');
    ps.forEach(p=>{setVerified(p,false);p.removeAttribute('data-spman');});
    recount();dirty();setMsg(`האימות הוסר מ-${ps.length} פסקאות ${what}. הדובר נשאר, אבל הזיהוי הבא יכול לשנות אותו.`);
  }
  return {verTargets,verifyFor,unverify};
}
