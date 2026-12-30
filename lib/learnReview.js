'use strict';
/* אישור לפני למידה: מה שנלמד מהשוואה בין הטקסט שהמערכת הפיקה לנוסח הסופי מוצג לליאת,
   ורק מה שאושר נכנס לזיכרון. מה שנדחה נשמר ברשימה ולא יוצע שוב. */
import {ruleKey} from './learn.js';

export const MAX_REJECTED=800;

// L: תוצאת learnFromPair. מחזיר את הפריטים להצגה
export function buildProposal(L,rules,rejected,extra={}){
  const rej=new Set(rejected||[]);
  const byKey=new Map((rules||[]).map(r=>[ruleKey(r.wrong,r.right),r]));
  const items=[];
  let silent=0;
  (L.candidates||[]).forEach(c=>{
    const key=ruleKey(c.wrong,c.right);
    if(rej.has(key)){silent++;return;}
    const ex=byKey.get(key);
    items.push({key,wrong:c.wrong,right:c.right,count:c.count,isNew:!ex,fixedBefore:ex?ex.fixed||0:0,example:(c.examples||[])[0]||''});
  });
  items.sort((a,b)=>(b.isNew-a.isNew)||(b.count-a.count));
  return {items,silent,punct:extra.punct||0,nums:extra.nums||'',spfix:[],spgroups:[],empty:!items.length&&!extra.punct&&!extra.nums};
}

// answer: {approved:[keys], punct:bool, nums:bool}. מחזיר L חדש בלי מה שלא אושר, ואת המפתחות שנדחו
export function applyApproval(L,prop,answer){
  const ok=new Set(answer.approved||[]);
  const shown=new Set(prop.items.map(i=>i.key));
  const rejected=[];
  const keep=[];
  (L.candidates||[]).forEach(c=>{
    const k=ruleKey(c.wrong,c.right);
    // מה שנדחה בעבר (לא הוצג) נשאר בחוץ, ומה שהוצג נכנס רק אם אושר
    if(shown.has(k)&&ok.has(k))keep.push(c);else if(shown.has(k))rejected.push(k);
  });
  const keepKeys=new Set(keep.map(c=>ruleKey(c.wrong,c.right)));
  const drop=k=>{delete L2.fixed[k];if(L2.ctxFixed)delete L2.ctxFixed[k];};
  const L2={...L,candidates:keep,fixed:{...L.fixed},ctxFixed:{...(L.ctxFixed||{})}};
  Object.keys(L2.fixed).forEach(k=>{if(!keepKeys.has(k))drop(k);});
  Object.keys(L2.ctxFixed).forEach(k=>{if(!keepKeys.has(k))delete L2.ctxFixed[k];});
  return {L:L2,rejected};
}

export const mergeRejected=(old,add)=>[...new Set([...(old||[]),...add])].slice(-MAX_REJECTED);
