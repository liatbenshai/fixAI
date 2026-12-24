/* כמה סימונים פתוחים יש בעבודה (לכרטיס בדף הבית): מקומות שדורשים תשומת לב לפי הבדיקה שלפני ייצוא.
   סופרים רק מספרים, תאריכים, דוברים חסרים ו"לא ברור". פיסוק והצעות אקדמיה לא נספרים, כדי שהמספר יישאר משמעותי. */
import {findIssues} from './precheck.js';

const COUNTED=new Set(['num','date','speaker','unclear']);

export function countOpenFlags(html,opts){
  if(typeof DOMParser==='undefined'||!html)return 0;
  const doc=new DOMParser().parseFromString('<div>'+html+'</div>','text/html');
  const ps=[...doc.querySelectorAll('p')];
  const paras=ps.map(p=>{
    const b=p.querySelector('b.sp');const s=p.textContent;
    return {body:b?s.slice(b.textContent.length):s,spName:b?b.textContent.replace(/:\s*$/,''):'',cls:p.className};
  });
  return findIssues(paras,opts).filter(x=>COUNTED.has(x.kind)).length;
}
