// בדיקת דפוסים בעבודות ישנות: אילו תיקונים חוזרים בכמה עבודות שונות, ומה מהם עדיין לא כלל במערכת.
// החלק הזה רק סופר. את ההסבר ("איזה סוג טעות זו") ואת ההצעות מוסיף Claude (app/api/patterns).
import {learnFromPair,ruleKey} from './learn.js';

export const MIN_JOBS=2,MAX_PAIRS=150;

/* jobs: [{id,name,baseline,final}]. rules: הכללים הקיימים.
   מחזיר זוגות {wrong,right,jobs,count,example,rule} מהחוזרים ביותר, לפי מספר עבודות שונות */
export function aggregatePairs(jobs,rules){
  const byKey=new Map((rules||[]).map(r=>[ruleKey(r.wrong,r.right),r]));
  const agg=new Map();
  (jobs||[]).forEach(j=>{
    if(!j.baseline||!j.final)return;
    let L;try{L=learnFromPair(j.baseline,j.final,[],[]);}catch(e){return;}
    L.candidates.forEach(c=>{
      const k=ruleKey(c.wrong,c.right);
      const o=agg.get(k)||{wrong:c.wrong,right:c.right,jobs:0,count:0,example:(c.examples||[])[0]||''};
      o.jobs++;o.count+=c.count;agg.set(k,o);
    });
  });
  return [...agg.entries()].filter(([,o])=>o.jobs>=MIN_JOBS)
    .map(([k,o])=>{const r=byKey.get(k);return {...o,rule:r?(r.mode||'learn'):null,ruleFixed:r?r.fixed||0:0};})
    .sort((a,b)=>(b.jobs-a.jobs)||(b.count-a.count)).slice(0,MAX_PAIRS);
}
