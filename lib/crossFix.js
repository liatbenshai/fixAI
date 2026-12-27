// תיקון חוזר בקבצי הלקוח: מה שתיקנת בתמליל אחד, מוצע גם בקבצים אחרים של אותו לקוח שעוד לא נמסרו.
// מחשבים רשימת שינויים לאישור (לכל קובץ בנפרד), ורק אחר כך משנים. אפשר לבטל כל קובץ.
import {learnFromPair,looksLikeSpellFix} from './learn.js';
import {finalContentOf} from './doc.js';
import {loadDict,isWord} from './hebDict.js';
import {planRules,applyPlan} from './applyRules.js';
import {listWorks,getWork,updateWork} from './db.js';
import {isDone} from './progress.js';

const MAX_FIXES=60;

/* מילים שהצורה הנכונה שלהן תלויה בהקשר (מין הנמען או הדובר, לשון יחיד או רבים, ועוד).
   תיקון שלהן בקובץ אחד לא אומר שגם בקובץ אחר הן טעות, ולכן הן לא מוצעות כתיקון גורף בקבצים אחרים. */
const CONTEXT_WORDS=new Set(['את','אתה','אתם','אתן','אני','הוא','היא','הם','הן','אנחנו','אנו','לך','לכם','לכן','שלך','שלכם','שלכן','אותך','אותו','אותה','אותם','אותן','בך','ממך','ממנו','ממנה','כל','כן','לא','זה','זו','זאת','אלה','אלו','אז']);
/* תיקון שלא ראוי להציע בקבצים אחרים: מילה בודדת שתקינה בעברית ואינה שיבוש של התיקון (החלפת מילה אחת באחרת), או מילה תלוית הקשר */
export function isContextFix(wrong,right){
  const w=String(wrong||'').trim();
  if(!w||/\s/.test(w))return false;
  if(CONTEXT_WORDS.has(w))return true;
  if(isWord(w)===true&&!looksLikeSpellFix(w,String(right||'').trim()))return true;
  return false;
}
export const withoutContextFixes=fixes=>(fixes||[]).filter(f=>!isContextFix(f.wrong,f.right));

// התיקונים שעשית מאז הלמידה האחרונה (או מול הבסיס), כזוגות {wrong,right}
export async function fixesFromEdits({baseline,learnedFrom,paras,settings}){
  const base=learnedFrom!=null&&learnedFrom!==''?learnedFrom:baseline;
  if(!base)return [];
  await loadDict();
  const L=learnFromPair(base,finalContentOf(paras,settings),[],[]);
  return withoutContextFixes(L.candidates.filter(c=>c.right&&!/^[\d\s.,:/-]+$/.test(c.wrong))).slice(0,MAX_FIXES).map(c=>({wrong:c.wrong,right:c.right,count:c.count}));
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
  await loadDict();
  fixes=withoutContextFixes(fixes);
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
