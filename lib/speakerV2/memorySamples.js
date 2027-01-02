import {unit} from './vectors.js';
import {VOICE_POLICY} from './policy.js';
import {overlapOf} from './overlapMarks.js';
export const MAX_PER_PERSON=12,MAX_PER_CLIENT=600;
export const fileMark=file=>file?{name:String(file.name||''),size:file.size,lastModified:file.lastModified}:null;
export function sameFileMark(a,b){
  return !!a&&!!b&&a.name===b.name&&a.size===b.size&&a.lastModified===b.lastModified;
}
const validMark=m=>!!m?.name&&Number.isFinite(m.size)&&m.size>0&&Number.isFinite(m.lastModified);
export const sampleId=s=>JSON.stringify([s.workId,s.file,s.a,s.b]);
export function embeddingKey(payload){
  const model=typeof payload?.model==='string'?payload.model.slice(0,120):'';
  const version=typeof payload?.model_version==='string'?payload.model_version.slice(0,120):'';
  return JSON.stringify([model||'voiceid',version||'unversioned-v1']);
}
export function validSample(s,scope){
  return !!scope&&s?.scope===scope&&typeof s.identity==='string'&&!!s.identity&&typeof s.person==='string'&&!!s.person&&
    typeof s.workId==='string'&&!!s.workId&&validMark(s.file)&&typeof s.model==='string'&&!!s.model&&
    Number.isFinite(s.a)&&Number.isFinite(s.b)&&s.a>=0&&s.b-s.a>=VOICE_POLICY.minClip&&
    Array.isArray(s.v)&&s.v.length<=4096&&!!unit(s.v,s.v.length);
}
export function enrollmentCandidates({lines,items,embs,identities,workId,workTitle,file,scope,model,conflicts=[]}){
  if(!scope||!validMark(fileMark(file)))return [];
  const ids=new Map(identities.map(x=>[x.label,x]));
  const blocked=new Set(conflicts.map(c=>c.name));
  return items.flatMap((it,i)=>{
    const l=lines[it.i],id=ids.get(l?.speaker),v=embs[i]?.length<=4096?unit(embs[i],embs[i]?.length):null;
    if(!id||overlapOf(l)||l.ver!==true||l.chk||it.quality?.usable!==true||blocked.has(l.speaker)||!v)return [];
    const s={scope,identity:id.key,person:id.name,workId:String(workId),workTitle:String(workTitle||'').slice(0,160),
      file:fileMark(file),a:it.a,b:it.b,model,v};
    return validSample(s,scope)?[{...s,id:sampleId(s),label:l.speaker,index:it.i}]:[];
  });
}
const overlaps=(a,b)=>sameFileMark(a.file,b.file)&&Math.min(a.b,b.b)>Math.max(a.a,b.a);
export function mergeSamples(existing,added,scope){
  const samples=existing.filter(s=>validSample(s,scope));
  let saved=0,duplicates=0,rejected=0;
  for(const s of added){
    if(!validSample(s,scope)){rejected++;continue;}
    const old=samples.find(x=>overlaps(x,s));
    if(old){if(old.identity===s.identity)duplicates++;else rejected++;continue;}
    if(samples.length>=MAX_PER_CLIENT||samples.filter(x=>x.identity===s.identity).length>=MAX_PER_PERSON){rejected++;continue;}
    const {id,label,index,...record}=s;
    samples.push(record);saved++;
  }
  return {samples,saved,duplicates,rejected};
}

// כשהעבודה המקורית פתוחה, איננו משתמשים באימות שהתבטל או בגבולות שהתעדכנו.
export function currentMemorySamples(samples,{workId,file,lines,plan,identities}){
  const byLabel=new Map(identities.map(i=>[i.label,i.key]));
  const current=new Map(plan.map(it=>[JSON.stringify([it.a,it.b]),lines[it.i]]));
  const staleIds=[];
  const kept=samples.filter(s=>{
    if(s.workId!==String(workId))return true;
    const l=current.get(JSON.stringify([s.a,s.b]));
    if(!sameFileMark(s.file,file)||l?.ver!==true||overlapOf(l)||l.chk||byLabel.get(l.speaker)!==s.identity){staleIds.push(sampleId(s));return false;}
    return true;
  });
  return {samples:kept,stale:staleIds.length,staleIds};
}
export function hasModelVersion(key){
  try{const value=JSON.parse(key);return Array.isArray(value)&&typeof value[1]==='string'&&!!value[1]&&value[1]!=='unversioned-v1';}catch(e){return false;}
}
