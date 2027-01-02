// בדיקה "משאירים עבודה אחת בחוץ": ראיות מאותה עבודה אינן יכולות לבסס את התחזית עבורה.
export function recordContextSample(c,fixed,kept,other){
  c.fixed+=fixed;c.kept+=kept;c.other=(c.other||0)+other;
  if(fixed)c.works++;
  if(fixed||kept||other)(c.samples||(c.samples=[])).push({fixed,kept,other});
}
export function replayContext(c){
  const other=c.other||0;
  let agree=0,disagree=0,attempts=0,works=0;
  for(const s of c.samples||[]){
    // לפחות שתי עבודות אחרות, ללא מקרה נגדי באותן עבודות.
    if(c.works-Number(s.fixed>0)<2||c.kept-s.kept>0||other-s.other>0)continue;
    agree+=s.fixed;disagree+=s.kept+s.other;attempts+=s.fixed+s.kept+s.other;works++;
  }
  const status=c.kept||other?'conflict':c.works>=3&&attempts&&disagree===0?'supported':'insufficient';
  return {agree,disagree,attempts,works,status};
}
// חלופות שנצפו בפועל (לא מחיקות/שכתוב נרחב שאינם מועמדי תיקון).
export function competingContexts(candidates){
  const map=new Map();
  for(const c of candidates){
    const key=c.wrong;
    if(!map.has(key))map.set(key,[]);
    map.get(key).push(c);
  }
  return map;
}
export function alternativeCount(map,row,context){
  return (map.get(row.wrong)||[]).filter(c=>c.right!==row.right).reduce((n,c)=>n+(c.ctx?.[context]||0),0);
}
