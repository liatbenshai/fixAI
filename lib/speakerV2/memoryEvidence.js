import {center,similarity,unit} from './vectors.js';
import {VOICE_POLICY} from './policy.js';
import {overlapOf} from './overlapMarks.js';
import {validSample,sameFileMark,hasModelVersion} from './memorySamples.js';
const MIN_SCORE=0.76,MIN_CLUE=0.62,MIN_SECOND=0.70;
export function memoryProfiles(samples,scope,identities,model,dimensions){
  const labels=new Map(identities.map(x=>[x.key,x.label])),groups=new Map(),conflicts=[];
  for(const s of samples){
    if(!validSample(s,scope)||!labels.has(s.identity)||s.model!==model||s.v.length!==dimensions)continue;
    if(!groups.has(s.identity))groups.set(s.identity,[]);
    groups.get(s.identity).push({...s,v:unit(s.v,dimensions)});
  }
  const profiles=[];
  for(const [id,ss] of groups){
    const name=labels.get(id);
    if(ss.some((x,i)=>ss.slice(0,i).some(y=>similarity(x.v,y.v)<VOICE_POLICY.profileCoherence))){
      conflicts.push({name,person:ss[0].person,count:ss.length});continue;
    }
    const v=center(ss,dimensions);
    if(v)profiles.push({name,v,samples:ss});
  }
  return {profiles,conflicts};
}
function compare(v,profiles,clip,file){
  return profiles.flatMap(p=>{
    // לא משווים דגימה לעצמה (גם כשאותו קובץ נפתח תחת מספר עבודה אחר).
    const refs=p.samples.filter(s=>!sameFileMark(s.file,file)||Math.min(clip.b,s.b)<=Math.max(clip.a,s.a));
    if(!refs.length)return [];
    const centroid=center(refs,v.length);
    if(!centroid)return [];
    const ranked=refs.map(s=>({sample:s,score:similarity(v,s.v)})).sort((a,b)=>b.score-a.score);
    const {v:_,scope,model,...reference}=ranked[0].sample;
    const recordings=new Set(refs.map(s=>JSON.stringify(s.file))).size;
    const sameRecording=refs.filter(s=>sameFileMark(s.file,file)).length;
    return [{name:p.name,score:similarity(v,centroid),referenceScore:ranked[0].score,
      secondScore:ranked[1]?.score??-1,reference,count:refs.length,recordings,sameRecording}];
  }).sort((a,b)=>b.score-a.score);
}
export function attachMemoryEvidence(result,lines,items,embs,{samples,scope,identities,model,file}){
  const dims=new Map();
  for(const [i,v] of embs.entries())if(!overlapOf(lines[items[i]?.i])&&v?.length<=4096&&unit(v,v?.length))dims.set(v.length,(dims.get(v.length)||0)+1);
  const counts=[...dims].sort((a,b)=>b[1]-a[1]);
  const dimensions=counts.length&&(!counts[1]||counts[0][1]>counts[1][1])?counts[0][0]:0;
  const {profiles,conflicts}=memoryProfiles(samples,scope,identities,model,dimensions);
  const rows=new Map(result.rows.map(r=>[r.i,r]));
  items.forEach((it,i)=>{
    const row=rows.get(it.i),v=unit(embs[i],dimensions);
    if(!row||overlapOf(lines[it.i])||it.quality?.usable===false||!v)return;
    const ranked=compare(v,profiles,it,file),[top,...other]=ranked;
    if(!top||top.score<MIN_CLUE)return;
    const margin=other.length?top.score-Math.max(...other.map(r=>Math.max(r.score,r.referenceScore))):Infinity;
    const strong=hasModelVersion(model)&&!result.conflicts?.length&&top.score>=MIN_SCORE&&top.referenceScore>=MIN_SCORE&&top.secondScore>=MIN_SECOND&&
      top.count>=2&&(top.recordings>=2||top.sameRecording>=2)&&margin>=VOICE_POLICY.knownMargin;
    row.history=ranked.filter((r,k)=>k===0||r.score>=MIN_CLUE&&(k<2||top.score-r.score<VOICE_POLICY.knownMargin));
    row.memoryPreferred=strong?top.name:null;
  });
  return {profileCount:profiles.length,conflicts,versionKnown:hasModelVersion(model)};
}
