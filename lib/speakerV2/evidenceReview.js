import {identities} from './identity.js';
import {contentEvidence} from './textEvidence.js';
import {sheetEvidence} from './sheetEvidence.js';
import {buildTurnEvidence} from './turnEvidence.js';
import {VOICE_POLICY} from './policy.js';
import {cutCompletion} from './cutCompletion.js';
import {isWord} from '../hebDict.js';
import {overlapOf} from './overlapMarks.js';
import {genderEvidence,rosterGenders} from './genderEvidence.js';

// כל הראיות נשמרות בנפרד. עדיפות לקול חזק, אבל אף תיקון אינו מוחל כאן.
export function buildEvidenceReview(lines,result,roster,client,sheet,{from=-Infinity,to=Infinity,items=[],onlyOverlap=false,onlyGender=false,end=null}={}){
  const id=identities(roster,client),sheets=sheetEvidence(lines,sheet,id),genderOf=rosterGenders(roster);
  const contents=lines.map(l=>contentEvidence(l.text,id));
  const turnsByLine=buildTurnEvidence(lines,result,id,roster,client,contents,sheets);
  const byIndex=new Map(result.rows.map(r=>[r.i,r])),byClip=new Map(items.map(it=>[it.i,it])),review=[];
  for(const [i,line] of lines.entries()){
    if(!Number.isFinite(line.t)||line.t<from||line.t>=to)continue;
    const overlap=overlapOf(line),cut=overlap?cutCompletion(lines,i,isWord):null;
    if(onlyOverlap&&!overlap)continue;
    const r=byIndex.get(i)||{clip:byClip.get(i)},content=contents[i],turns=turnsByLine.get(i)||[];
    const external=[...(content?[content]:[]),...(sheets.get(i)||[])];
    const leads=[...external,...turns.filter(t=>t.suggestible).map(t=>({...t,source:'turn'})),...(r.memoryPreferred?[{name:r.memoryPreferred,source:'memory'}]:[])];
    const gender=onlyOverlap?null:genderEvidence(line,r,genderOf,leads);
    if(onlyGender&&!gender)continue;
    const next=i+1<lines.length?lines[i+1].t:end,listenEnd=Math.min(next??line.t,to,line.t+45);
    const genderAudio=Number.isFinite(next)&&listenEnd>line.t?{a:line.t,b:listenEnd,limited:listenEnd<next}:null;
    const ranked=r.voices||[],leading=ranked[0];
    const voices=ranked.filter((v,k)=>k<2||leading.score-v.score<VOICE_POLICY.knownMargin||external.some(e=>e.name===v.name));
    const history=r.history||[],historyLead=history[0],memoryPreferred=r.memoryPreferred||null;
    const strongVoice=r.referenceKind==='verified'?r.best:null;
    const names=new Set([...(strongVoice?[strongVoice]:[]),...external.map(e=>e.name||e.observed)]);
    if(line.ver===true)names.add(line.speaker);
    const externalNames=new Set(external.map(e=>e.name||e.observed));
    const externalConflict=externalNames.size>1||external.some(e=>!e.name);
    const weakVoiceConflict=!strongVoice&&leading&&leading.score>=VOICE_POLICY.knownSimilarity-0.1&&
      external.some(e=>e.name&&e.name!==leading.name);
    const clusterConflict=r.referenceKind==='cluster'&&external.some(e=>ranked.some(v=>v.name===e.name));
    const historyConflict=!!historyLead&&(
      (strongVoice&&historyLead.name!==strongVoice)||
      (line.ver===true&&historyLead.name!==line.speaker)||
      external.some(e=>e.name&&e.name!==historyLead.name)||
      (history.length>1&&historyLead.score-history[1].score<VOICE_POLICY.knownMargin));
    const conflict=names.size>1||externalConflict||!!weakVoiceConflict||clusterConflict||historyConflict||!!(gender&&(gender.labelConflict||gender.voiceConflict||gender.contextConflict));
    const ambiguous=!strongVoice&&voices.length>1&&leading.score>=VOICE_POLICY.knownSimilarity-0.1&&
      r.margin<VOICE_POLICY.knownMargin;
    const different=external.some(e=>!e.name||e.name!==line.speaker);
    const poor=r.clip?.quality?.usable===false;
    const historyDifferent=history.some(h=>h.name!==line.speaker);
    if(!overlap&&r.status!=='diff'&&!conflict&&!different&&!ambiguous&&!poor&&!historyDifferent&&!turns.length&&!gender)continue;
    const options=new Set();
    if(!onlyGender&&line.ver!==true&&!overlap){
      if(r.best)options.add(r.best);
      for(const e of external)if(e.name)options.add(e.name);
      for(const turn of turns)if(turn.suggestible&&turn.name)options.add(turn.name);
      if(!poor)for(const h of history)options.add(h.name);
      if(!poor)for(const v of voices)if(v.score>=VOICE_POLICY.knownSimilarity-0.1)options.add(v.name);
      options.delete(line.speaker);
    }
    // אמירה מפורשת יכולה להוביל כשהקול חלש/דומה, כל עוד אין ראיה חיצונית סותרת.
    const historicalDisagrees=memoryPreferred&&external.some(e=>!e.name||e.name!==memoryPreferred);
    const preferred=onlyGender||line.ver===true||overlap?null:strongVoice||
      (!externalConflict&&!historicalDisagrees&&content?.name)||
      (!externalConflict&&!historicalDisagrees&&memoryPreferred)||
      (!external.length&&!history.length&&r.status==='diff'?r.best:null);
    review.push({i,speaker:line.speaker,text:line.text,t:line.t,verified:line.ver===true,clip:r.clip,voices,
      external,turns,overlap,cut,gender,genderAudio,conflict,ambiguous,history,historyConflict,memoryPreferred,weakVoiceConflict:!!weakVoiceConflict,preferred:options.has(preferred)?preferred:null,strongVoice,
      context:[lines[i-1],lines[i+1]].map(l=>l?{speaker:l.speaker,text:l.text.slice(0,180)}:null),
      options:[...options],cluster:r.referenceKind==='cluster'?{name:r.best,reference:r.reference,size:r.groupSize}:null});
  }
  return review;
}
