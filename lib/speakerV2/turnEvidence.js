import {turnNames} from './turnNames.js';
import {turnCue} from './turnCue.js';
import {independentTurnAnchor} from './turnAnchors.js';
import {overlapOf} from './overlapMarks.js';

// טווח ראשוני ושמרני; לא מגלגלים ציפייה מעבר לשינוי נושא/זמן.
export const TURN_LIMIT=Object.freeze({paragraphs:5,seconds:120});
const timed=l=>Number.isFinite(l?.t)&&l.t>=0;
export function withinTurnWindow(lines,source,target,limit=TURN_LIMIT){
  const lo=Math.min(source,target),hi=Math.max(source,target);
  if(hi-lo>limit.paragraphs||!timed(lines[lo])||!timed(lines[hi])||lines[hi].t-lines[lo].t>limit.seconds)return false;
  for(let i=lo+1;i<=hi;i++)if(!timed(lines[i])||lines[i].t<=lines[i-1].t)return false;
  return true;
}
export function buildTurnEvidence(lines,result,id,roster,client,contents,sheets,limit=TURN_LIMIT){
  const names=turnNames(id,roster,client),byIndex=new Map(result.rows.map(r=>[r.i,r]));
  const cues=lines.map(l=>overlapOf(l)?null:turnCue(l.text,names));
  const anchors=lines.map((l,i)=>independentTurnAnchor(l,byIndex.get(i),contents[i],sheets.get(i)||[]));
  const evidence=new Map();
  const add=(i,e)=>{if(!evidence.has(i))evidence.set(i,[]);evidence.get(i).push(e);return e;};
  const cueRef=(i,part)=>({name:part.name,observed:part.observed,from:i,time:lines[i].t,text:cues[i].text});
  let pending=null;
  for(let i=0;i<lines.length;i++){
    const cue=cues[i],anchor=anchors[i];
    // תודה לדובר ביניים אינה מבטלת בהכרח את ההזמנה הקודמת.
    if(pending&&(cue?.invite||cue?.thanks?.name===pending.ref.name||!withinTurnWindow(lines,pending.from,i,limit))){
      pending.summary.status=cue?.invite?'superseded':cue?.thanks?.name===pending.ref.name?'closed':'expired';pending=null;
    }
    if(pending){
      const extra={...pending.ref,kind:'invited',offset:i-pending.from,anchor:anchor?.kind||null};
      if(anchor?.name===pending.ref.name){
        add(i,{...extra,status:'supported',actual:anchor.name,suggestible:false});
        pending.summary.status='supported';pending.summary.target=i;
        for(const hint of pending.possible){hint.status='unconfirmed-before-target';hint.suggestible=false;hint.target=i;}
        pending=null;
      }else if(anchor){
        add(i,{...extra,status:'intervening',actual:anchor.name,suggestible:false});
        pending.summary.intervening=(pending.summary.intervening||0)+1;
      }else if(!cue&&!overlapOf(lines[i])){
        pending.possible.push(add(i,{...extra,status:'possible',suggestible:true}));
      }
    }
    if(!cue||!timed(lines[i]))continue;
    if(cue.thanks){
      const ref=cueRef(i,cue.thanks),summary=add(i,{...ref,kind:'thanks-source',status:ref.name?'unresolved':'ambiguous-name'});
      if(ref.name&&anchor?.name===ref.name)summary.status='self-address';
      else if(ref.name){
        let possible=null,found=null;
        for(let j=i-1;j>=0&&withinTurnWindow(lines,i,j,limit);j--){
          const a=anchors[j];
          if(a?.name===ref.name){found=j;break;}
          if(cues[j])break;
          if(!a&&!overlapOf(lines[j])&&possible===null)possible=j;
        }
        const target=found??possible;
        if(target!==null){
          const supported=found!==null;
          add(target,{...ref,kind:'thanked',status:supported?'supported':'possible',offset:i-target,
            anchor:anchors[target]?.kind||null,suggestible:!supported});
          summary.status=supported?'supported':'possible';summary.target=target;
        }
      }
    }
    if(cue.invite){
      const ref=cueRef(i,cue.invite),summary=add(i,{...ref,kind:'invite-source',status:ref.name?'unresolved':'ambiguous-name'});
      if(ref.name&&anchor?.name===ref.name)summary.status='self-address';
      else if(ref.name)pending={from:i,ref,summary,possible:[]};
    }
  }
  if(pending)pending.summary.status='unresolved';
  return evidence;
}
