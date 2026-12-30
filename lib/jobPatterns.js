// בדיקת דפוסים בעבודות ישנות: אילו תיקונים חוזרים בכמה עבודות שונות, ומה מהם עדיין לא כלל במערכת.
// החלק הזה רק סופר. את ההסבר ("איזה סוג טעות זו") ואת ההצעות מוסיף Claude (app/api/patterns).
import {learnFromPair,ruleKey} from './learn.js';

export const MIN_JOBS=2,MAX_PAIRS=150;

/* צבירה בחלקים: מוסיפים קבוצת עבודות לצובר אחד, וכך אפשר לעבור על כל העבודות בלי להחזיק את כולן בזיכרון */
export function newAgg(){return new Map();}
export function addJobs(agg,jobs){
  let n=0;
  (jobs||[]).forEach(j=>{
    if(!j.baseline||!j.final)return;
    let L;try{L=learnFromPair(j.baseline,j.final,[],[]);}catch(e){return;}
    n++;
    L.candidates.forEach(c=>{
      const k=ruleKey(c.wrong,c.right);
      const o=agg.get(k)||{wrong:c.wrong,right:c.right,jobs:0,count:0,example:(c.examples||[])[0]||''};
      o.jobs++;o.count+=c.count;agg.set(k,o);
    });
  });
  return n;
}
// כמה עבודות נדרשות כדי שזה ייחשב דפוס: ככל שיש יותר עבודות, הסף עולה
export const minJobsFor=total=>total>=40?4:total>=12?3:MIN_JOBS;
export function finishAgg(agg,rules,total){
  const min=minJobsFor(total);
  const byKey=new Map((rules||[]).map(r=>[ruleKey(r.wrong,r.right),r]));
  return [...agg.entries()].filter(([,o])=>o.jobs>=min)
    .map(([k,o])=>{const r=byKey.get(k);return {...o,rule:r?(r.mode||'learn'):null,ruleFixed:r?r.fixed||0:0};})
    .sort((a,b)=>(b.jobs-a.jobs)||(b.count-a.count)).slice(0,MAX_PAIRS);
}
export function aggregatePairs(jobs,rules){
  const agg=newAgg();const n=addJobs(agg,jobs);
  return finishAgg(agg,rules,Math.min(n,11));
}
