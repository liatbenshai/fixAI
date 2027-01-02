// רושמים מזהי עבודות אמיתיים, לא את השם האחרון. די בשני מזהים כדי לבסס את שער המינימום.
// אין המרה של מוני העבר: אי אפשר לדעת מהם אם A→B→A הייתה עבודה חוזרת.
export function bumpDistinctWorks(previous,keys,workId,keep){
  const next={...(previous||{})};
  if(workId)for(const k of keys){
    const ids=Array.isArray(next[k])?next[k]:[];
    next[k]=[...new Set([...ids,String(workId)])].slice(0,2);
  }
  for(const k of Object.keys(next))if(!keep.has(k))delete next[k];
  return next;
}
export const independentWorks=(rule,th)=>new Set((Array.isArray(th?.distinctJobs?.[rule.wrong+'\u0001'+rule.right])?th.distinctJobs[rule.wrong+'\u0001'+rule.right]:[]).filter(Boolean)).size;
