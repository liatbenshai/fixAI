import {center,similarity} from './vectors.js';

// אך ורק אימות מפורש. דגימות מאומתות סותרות אינן בסיס לזיהוי.
export function buildProfiles(samples,dimensions,policy){
  const by=new Map();
  for(const s of samples){
    if(s.line.ver!==true||!s.line.speaker||s.it.quality?.usable===false)continue;
    if(!by.has(s.line.speaker))by.set(s.line.speaker,[]);
    by.get(s.line.speaker).push(s);
  }
  const profiles=[],conflicts=[];
  for(const [name,group] of by){
    const coherent=group.every((a,i)=>group.slice(0,i).every(b=>similarity(a.v,b.v)>=policy.profileCoherence));
    const v=coherent?center(group,dimensions):null;
    if(!v){conflicts.push({name,items:group.map(s=>s.it)});continue;}
    profiles.push({name,v,samples:group});
  }
  return {profiles,conflicts};
}
export function rankProfiles(v,profiles){
  return profiles.map(p=>{
    const refs=p.samples.map(s=>({it:s.it,score:similarity(v,s.v)})).sort((a,b)=>b.score-a.score);
    return {name:p.name,score:similarity(v,p.v),reference:refs[0].it,referenceScore:refs[0].score};
  }).sort((a,b)=>b.score-a.score);
}
