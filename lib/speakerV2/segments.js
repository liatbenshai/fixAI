import {MAX_WIN} from '../voiceId.js';
import {VOICE_POLICY} from './policy.js';
import {overlapOf} from './overlapMarks.js';

// חותמות העורך הן הערכה: אין לדגום כאשר גבולות הפסקה אינם מובחנים.
export function planVoiceV2(lines,end){
  const counts=new Map();
  let prev=-1;
  for(const l of lines){
    if(!Number.isFinite(l.t)||l.t<0)continue;
    if(l.t<prev)return [];
    counts.set(l.t,(counts.get(l.t)||0)+1);prev=l.t;
  }
  return lines.flatMap((l,i)=>{
    // לא קופצים מעל פסקה ללא זמן או מעל חותמת כפולה.
    const lim=i+1<lines.length?lines[i+1].t:end;
    if(overlapOf(l)||!l.speaker||!Number.isFinite(l.t)||l.t<0||counts.get(l.t)!==1||
        !Number.isFinite(lim)||lim<=l.t||counts.get(lim)>1||
        (Number.isFinite(end)&&lim>end))return [];
    const d=lim-l.t,a=Math.round((l.t+0.1*d)*100)/100;
    const b=Math.round(Math.min(lim-0.1*d,a+MAX_WIN)*100)/100;
    return b-a>=VOICE_POLICY.minClip?[{i,a,b,d}]:[];
  });
}
