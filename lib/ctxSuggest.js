// הצעות הקשר: מילה תקינה בעברית ("באר", "תלית") שתיקנת שוב ושוב באותו הקשר ("באר" כשאחריה "אילן שיבא") ולא השארת שם.
// מציעים לקבוע את ההקשר הזה כתיקון קבוע, רק במקום הזה. לא משנים כלום בלי אישור. כללים קיימים לא משתנים.
import {hasTaughtContext,ctxLabel} from './learn.js';
export const SUGGEST_MIN=2,SUGGEST_MAX=40;
export const suggKey=(r,key)=>r.wrong+'\u0001'+r.right+'\u0001'+key;
// isWord: מילה תקינה בעברית (true/false/null). rejected: מפתחות שנדחו
export function suggestContexts(rules,isWord,rejected=[],max=SUGGEST_MAX){
  const rej=new Set(rejected||[]);
  const out=[];
  (rules||[]).forEach(r=>{
    if(!r.id||r.source==='manual'||r.source==='context'||r.mode==='always'||r.mode==='off')return;
    if(/\s/.test(r.wrong)||isWord(r.wrong)!==true)return;      // רק מילה בודדת שהיא מילה תקינה
    if(Object.values(r.contexts||{}).some(c=>c&&c.mode))return;   // כבר הגדרת או כיבית הקשר לכלל הזה
    const cand=Object.entries(r.contexts||{}).filter(([k,c])=>c&&(c.fixed||0)>=SUGGEST_MIN&&!(c.kept||0)&&!rej.has(suggKey(r,k)))
      .sort((a,b)=>b[1].fixed-a[1].fixed).slice(0,2);
    cand.forEach(([k,c])=>out.push({id:r.id,wrong:r.wrong,right:r.right,key:k,fixed:c.fixed,label:ctxLabel(k),r}));
  });
  return out.sort((a,b)=>b.fixed-a.fixed).slice(0,max);
}
// מה נכתב לכלל כשמאשרים: ההקשר הופך לתיקון קבוע (mode always), ושאר ההקשרים לא משתנים
export const approvePatch=(r,key)=>({contexts:{...(r.contexts||{}),[key]:{...(r.contexts[key]||{}),mode:'always'}}});
