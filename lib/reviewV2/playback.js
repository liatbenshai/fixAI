// מנגנים מקטע תחום בטווח התמלול הנכון, לעולם לא קופצים בשקט לטווח אחר.
import {MAX_PLAY} from '../finalCheck.js';
export function reviewWindow(item,lead=5,ranges=[],duration){
  const t=item?.t;
  if(!Number.isFinite(t)||t<0)return null;
  const limit=Number.isFinite(duration)&&duration>0?duration:Infinity;
  if(t>=limit)return null;
  const range=ranges.length?ranges.find(r=>t>=r.start&&t<(r.end??limit)):null;
  if(ranges.length&&!range)return null;
  const start=Math.max(range?.start??0,t-Math.max(0,lead));
  const validEnd=Number.isFinite(item.end)&&item.end>t?item.end:t+10;
  const stop=Math.min(validEnd,start+MAX_PLAY,range?.end??Infinity,limit);
  return stop>start?{start,stop,truncated:stop<validEnd}:null;
}
