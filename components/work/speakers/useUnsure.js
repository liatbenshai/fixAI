'use client';
// דובר לא בטוח: סימון פסקאות שהמתמללת לא בטוחה מי הדובר שלהן, ושינוי המוני אחר כך.
// מצב נפרד ממאומת: הפסקה היא "לבדיקה" ולא עוגן, וזיהוי חכם/מחדש יכול לשנות אותה. הסימון עצמו ב-components/work/dom.js (setUnsure, isUnsure).
import {spOf,setSpeakerOn,setUnsure,isUnsure,isVerified,setVerified} from '../dom.js';

const setVerifiedOff=p=>{setVerified(p,false);p.removeAttribute('data-spman');};

const nameOf=p=>{const b=spOf(p);return b?b.textContent.replace(/:\s*$/,''):'';};
export const unsureOf=(ed,name)=>[...ed.current.querySelectorAll('p[data-spun]')].filter(p=>name==null||nameOf(p)===name);

export function useUnsure({ed,spRef,verTargets,snapSp,recount,dirty,setMsg}){
  // הפסקאות המסומנות (או של הסמן) הן של הדובר הזה, אבל לא בטוח
  function markUnsure(i){
    const sp=spRef.current[i];const ps=verTargets();
    if(!sp||!ps.length){setMsg('קודם מסמנים בתמליל את הפסקאות (או מעמידים את הסמן בפסקה), ואז בוחרים "לא בטוח".');return;}
    snapSp(`${ps.length} פסקאות של ${sp.name}, לא בטוח`);
    ps.forEach(p=>{if(nameOf(p)!==sp.name)setSpeakerOn(p,sp,true);setUnsure(p,true);});
    recount();dirty();setMsg(`${ps.length} פסקאות סומנו "${sp.name}?" (לא בטוח). ב-⋯ של הדובר אפשר אחר כך לשנות או לאשר את כולן בבת אחת.`);
  }
  // הסרת הסימון בלבד: הדובר נשאר
  function clearUnsure(ps,what){
    ps=ps.filter(isUnsure);if(!ps.length){setMsg('אין כאן פסקאות לא בטוחות.');return;}
    snapSp('הסרת "לא בטוח"');
    ps.forEach(p=>setUnsure(p,false));
    recount();dirty();setMsg(`הסימון "לא בטוח" הוסר מ-${ps.length} פסקאות ${what}. הדובר נשאר.`);
  }
  // כל הלא-בטוחים של דובר: לדובר אחר (בחירה ידנית, הסימון יורד) או לאישור כמאומת
  function reassignUnsure(i,target){
    const from=spRef.current[i],to=spRef.current[target];if(!from||!to)return;
    const ps=unsureOf(ed,from.name);if(!ps.length){setMsg(`אין פסקאות לא בטוחות של "${from.name}".`);return;}
    snapSp(`${ps.length} פסקאות לא בטוחות ל${to.name}`);
    ps.forEach(p=>setSpeakerOn(p,to,true));
    recount();dirty();setMsg(`${ps.length} פסקאות לא בטוחות של "${from.name}" עברו ל"${to.name}".`);
  }
  function confirmUnsure(i){
    const sp=spRef.current[i];if(!sp)return;
    const ps=unsureOf(ed,sp.name);if(!ps.length){setMsg(`אין פסקאות לא בטוחות של "${sp.name}".`);return;}
    snapSp(`אישור ${ps.length} פסקאות של ${sp.name}`);
    ps.forEach(p=>setSpeakerOn(p,sp,true,true));
    recount();dirty();setMsg(`${ps.length} פסקאות של "${sp.name}" אושרו כמאומתות ✔.`);
  }
  // קפיצה לפסקה הלא-בטוחה הבאה של הדובר (אחרי הסמן), ואם אין אז לראשונה
  function gotoUnsure(i){
    const sp=spRef.current[i];if(!sp)return;
    const ps=unsureOf(ed,sp.name);if(!ps.length)return;
    const g=getSelection();const at=g.rangeCount?g.getRangeAt(0).startContainer:null;
    const next=(at&&ps.find(p=>p.compareDocumentPosition(at)&Node.DOCUMENT_POSITION_PRECEDING&&!p.contains(at)))||ps[0];
    next.scrollIntoView({block:'center'});
    const r=document.createRange();r.selectNodeContents(next);r.collapse(false);g.removeAllRanges();g.addRange(r);
  }
  // סימון בתוך התמליל: הפסקאות (מסומנות, או של הסמן) מקבלות "לא בטוח" / "מאומת" / בלי סימון. הדובר שכתוב בפסקה נשאר.
  // kind: 'unsure' | 'ver' | 'clear'. סימון שכבר קיים בכל הפסקאות מוסר (שוב F6 = ביטול)
  function markParas(kind,paras){
    const ps=(paras||verTargets()).filter(p=>spOf(p));
    if(!ps.length){setMsg('מעמידים את הסמן בפסקה (או מסמנים כמה פסקאות) ואז F6 = לא בטוח, Alt+A (או Shift+F6) = מאומת. או קליק ימני על שם הדובר.');return;}
    if(kind==='clear'||(kind==='unsure'&&ps.every(isUnsure))||(kind==='ver'&&ps.every(isVerified))){
      snapSp('הסרת סימון דובר');ps.forEach(p=>{setUnsure(p,false);if(isVerified(p)){setVerifiedOff(p);}});
      recount();dirty();setMsg(`הסימון הוסר מ-${ps.length} פסקאות. הדובר נשאר.`);return;
    }
    if(kind==='unsure'){
      snapSp(`${ps.length} פסקאות, לא בטוח`);ps.forEach(p=>setUnsure(p,true));
      recount();dirty();setMsg(`${ps.length} פסקאות סומנו "דובר לא בטוח" (?). F6 שוב מבטל. אפשר לשנות את כולן בבת אחת ב-⋯ של הדובר.`);return;
    }
    snapSp(`אימות ${ps.length} פסקאות`);
    ps.forEach(p=>{const sp=spRef.current.find(x=>x.name===nameOf(p));if(sp)setSpeakerOn(p,sp,true,true);});
    recount();dirty();setMsg(`${ps.length} פסקאות סומנו "דובר מאומת" ✔. Alt+A שוב מבטל.`);
  }
  // נתב של פעולות התפריט: מחזיר true אם טיפל
  function unsureAction(i,v){
    if(v==='uns')markUnsure(i);
    else if(v==='uns:here')markParas('unsure');
    else if(v==='uns:sel')clearUnsure(verTargets(),'מסומנות');
    else if(v==='uns:clear'){const s=spRef.current[i];clearUnsure(unsureOf(ed,s&&s.name),'של '+(s&&s.name));}
    else if(v==='uns:all')clearUnsure(unsureOf(ed),'בתמליל');
    else if(v==='uns:ok')confirmUnsure(i);
    else if(v==='uns:go')gotoUnsure(i);
    else if(v&&v.startsWith('uns:to:'))reassignUnsure(i,+v.slice(7));
    else return false;
    return true;
  }
  return {unsureAction,markParas};
}
