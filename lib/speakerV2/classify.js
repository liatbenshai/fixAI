import {unit} from './vectors.js';
import {VOICE_POLICY} from './policy.js';
import {buildProfiles,rankProfiles} from './profiles.js';
import {groupUnknowns} from './unknowns.js';
import {overlapOf} from './overlapMarks.js';

// מחזיר הצעות בלבד; לא משנה את התמליל ולא שומר שום מידע.
export function classifyVoiceV2(lines,items,embs,usedNames=[],policy=VOICE_POLICY){
  // אורך הווקטור נקבע מהמידה השכיחה בנתונים התקינים.
  const dims=new Map();
  for(const [i,v] of embs.entries())if(!overlapOf(lines[items[i]?.i])&&Array.isArray(v)&&v.length&&v.length<=4096&&unit(v,v.length))
    dims.set(v.length,(dims.get(v.length)||0)+1);
  const counts=[...dims].sort((a,b)=>b[1]-a[1]);
  const dimensions=counts.length&&(!counts[1]||counts[0][1]>counts[1][1])?counts[0][0]:0;
  const samples=items.flatMap((it,k)=>{
    const line=lines[it.i],v=unit(embs[k],dimensions);
    if(!line||overlapOf(line)||!v||!Number.isFinite(it.a)||!Number.isFinite(it.b)||it.b-it.a<policy.minClip)return [];
    return [{it,line,v}];
  });
  const {profiles,conflicts}=buildProfiles(samples,dimensions,policy);
  const rows=[],unknown=[];
  for(const s of samples){
    const {it,line,v}=s;
    const row={i:it.i,speaker:line.speaker,status:line.ver===true?'ver':'unsure',clip:it};
    rows.push(row);
    if(line.ver===true||!profiles.length)continue;
    const [first,...others]=rankProfiles(v,profiles);
    const margin=others.length?first.score-Math.max(...others.map(o=>Math.max(o.score,o.referenceScore))):null;
    Object.assign(row,{voices:[first,...others],margin});
    if(it.quality?.usable===false)continue;
    if(!conflicts.length&&first.score>=policy.knownSimilarity&&first.referenceScore>=policy.knownSimilarity&&
        (margin===null||margin>=policy.knownMargin)){
      Object.assign(row,{best:first.name,score:first.score,margin,reference:first.reference,referenceKind:'verified',
        status:first.name===line.speaker?'same':'diff'});
    }else if(!conflicts.length&&[first,...others].every(o=>Math.max(o.score,o.referenceScore)<=policy.unknownSimilarity))unknown.push(s);
  }
  const cluster=groupUnknowns(unknown,[...usedNames,...lines.map(l=>l.speaker)],policy);
  const byIndex=new Map(rows.map(r=>[r.i,r]));
  for(const p of cluster)Object.assign(byIndex.get(p.i),p,{status:'diff'});
  return {ok:true,rows,profileCount:profiles.length,conflicts,invalid:items.length-samples.length};
}
