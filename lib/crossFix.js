// תיקון חוזר בקבצי הלקוח: מה שתיקנת בתמליל אחד, מוצע גם בקבצים אחרים של אותו לקוח שעוד לא נמסרו.
// מחשבים רשימת שינויים לאישור (לכל קובץ בנפרד), ורק אחר כך משנים. אפשר לבטל כל קובץ.
import {learnFromPair} from './learn.js';
import {finalContentOf} from './doc.js';
import {loadDict} from './hebDict.js';
import {planRules,applyPlan} from './applyRules.js';
import {listWorks,getWork,updateWork} from './db.js';
import {isDone} from './progress.js';

const MAX_FIXES=60;

// התיקונים שעשית מאז הלמידה האחרונה (או מול הבסיס), כזוגות {wrong,right}
export async function fixesFromEdits({baseline,learnedFrom,paras,settings}){
  const base=learnedFrom!=null&&learnedFrom!==''?learnedFrom:baseline;
  if(!base)return [];
  await loadDict();
  const L=learnFromPair(base,finalContentOf(paras,settings),[],[]);
  return L.candidates.filter(c=>c.right&&!/^[\d\s.,:/-]+$/.test(c.wrong)).slice(0,MAX_FIXES).map(c=>({wrong:c.wrong,right:c.right,count:c.count}));
}
export const mergeFixes=(...lists)=>{
  const m=new Map();lists.flat().forEach(f=>{if(f&&f.wrong&&f.right)m.set(f.wrong+'\u0001'+f.right,f);});
  return [...m.values()].slice(0,MAX_FIXES);
};

// קבצים אחרים של אותו לקוח (אותה תיקייה) שעוד לא נמסרו
export async function siblingWorks(work){
  const folder=work.meta&&work.meta.folder;if(!folder)return [];
  const all=await listWorks();
  return all.filter(w=>w.id!==work.id&&w.meta&&w.meta.folder===folder&&!isDone(w));
}

/* מחשב לכל קובץ את השינויים. מחזיר [{work, root, plan}] רק לקבצים שיש בהם שינוי */
export async function planClient(work,fixes,settings){
  if(!fixes.length)return [];
  const sibs=await siblingWorks(work);
  const rules=fixes.map(f=>({source:'manual',mode:'always',word:true,wrong:f.wrong,right:f.right}));
  const out=[];
  for(const s of sibs){
    const w=await getWork(s.id);
    if(!w.html)continue;
    const root=document.createElement('div');root.innerHTML=w.html;
    const plan=planRules(root,{rules,settings,onlyRules:true});
    if(plan.changes.length)out.push({work:w,root,plan});
  }
  return out;
}

/* מחיל את השינויים שנבחרו בקובץ ושומר אותו. מחזיר {n, prevHtml, stamp} לביטול */
export async function applyToWork(item,ids){
  const prevHtml=item.work.html;
  const n=applyPlan(item.plan,ids);
  if(!n)return {n:0};
  const stamp=await updateWork(item.work.id,{html:item.root.innerHTML});
  return {n,prevHtml,stamp};
}
export async function undoWork(id,prevHtml){
  await updateWork(id,{html:prevHtml});
}
