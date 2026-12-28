// תמלול חלקי: טווח זמן בהקלטה (work.meta.ranges = [{start,end}...] בשניות; work.meta.range הישן = טווח יחיד, עדיין נקרא). בלי טווח, כל ההקלטה מתומללת.
// מקבל "mm:ss", "hh:mm:ss", או מספר שניות; מחזיר שניות או null.
export function parseClock(v){
  if(v==null)return null;
  const s=String(v).trim().replace(/[.,]/g,':');if(!s)return null;
  if(!/^\d+(:\d{1,2}){0,2}$/.test(s))return null;
  const a=s.split(':').map(Number);
  if(a.length>1&&a.slice(1).some(n=>n>59))return null;
  return a.reduce((t,n)=>t*60+n,0);
}
export function clock(sec){
  sec=Math.max(0,Math.round(+sec||0));
  const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60,p=n=>String(n).padStart(2,'0');
  return p(h)+':'+p(m)+':'+p(s);
}
// כל הטווחים התקפים מתוך meta, ממוינים וממוזגים: [{start,end|null}]. [] = כל ההקלטה.
// end=null (רק בטווח האחרון) = עד סוף ההקלטה. תואם לאחור לעבודות עם meta.range יחיד.
export function rangesOf(meta){
  const raw=meta&&Array.isArray(meta.ranges)?meta.ranges:(meta&&meta.range?[meta.range]:[]);
  const a=[];
  for(const r of raw){
    if(!r)continue;
    const start=r.start!=null&&r.start>0?+r.start:0;
    const end=r.end!=null&&r.end>0?+r.end:null;
    if(end!=null&&end<=start)continue;
    a.push({start,end});
  }
  a.sort((x,y)=>x.start-y.start);
  const out=[];
  for(const r of a){
    const last=out[out.length-1];
    if(last&&(last.end==null||r.start<=last.end)){last.end=last.end==null||r.end==null?null:Math.max(last.end,r.end);}
    else out.push({...r});
  }
  if(out.length===1&&!out[0].start&&out[0].end==null)return [];
  return out;
}
// הטווח העוטף (מתחילת הראשון עד סוף האחרון), או null. לקוד שצריך רק גבולות כלליים.
export function rangeOf(meta){
  const a=rangesOf(meta);if(!a.length)return null;
  return {start:a[0].start,end:a[a.length-1].end};
}
// מצמיד זמן לתוך הטווחים. dir>0: מה שבפער קופץ להתחלת הקטע הבא; dir<0: לסוף הקטע הקודם.
// אחרי הקטע האחרון: סופו. אם אין טווחים, מחזיר את הזמן כמו שהוא.
export function snapToRanges(ranges,t,dir=1,dur=0){
  if(!ranges||!ranges.length)return t;
  const lim=r=>r.end!=null?r.end:(dur||1e9);
  for(let i=0;i<ranges.length;i++){
    const r=ranges[i];
    if(t>=r.start&&t<=lim(r))return t;
    if(t<r.start)return dir<0&&i>0?lim(ranges[i-1]):r.start;
  }
  return lim(ranges[ranges.length-1]);
}
// אינדקס הקטע שבו נמצא הזמן (או -1)
export function rangeIndexAt(ranges,t,dur=0){
  return (ranges||[]).findIndex(r=>t>=r.start&&t<=(r.end!=null?r.end:(dur||1e9)));
}
export function rangeNote(meta,dur){
  const a=rangesOf(meta);if(!a.length)return '';
  const full=(meta&&meta.duration)||dur||0;
  const end=r=>r.end!=null?r.end:full;
  const one=r=>'מנקודת זמן '+clock(r.start)+' עד נקודת זמן '+(end(r)?clock(end(r)):'סוף ההקלטה');
  if(a.length===1)return 'לבקשת מזמין העבודה תומלל '+one(a[0]);
  return 'לבקשת מזמין העבודה תומללו '+a.length+' קטעים מההקלטה: '+a.map((r,i)=>'קטע '+(i+1)+' '+one(r)).join('; ');
}
// meta חדש מהשורות שהוקלדו [[התחלה,סיום],...]; שורה ריקה מדולגת; null אם קלט לא תקין
export function metaWithRanges(meta,rows){
  const list=[];
  for(const [st,en] of rows||[]){
    const a=String(st==null?'':st).trim(),b=String(en==null?'':en).trim();
    if(!a&&!b)continue;
    const s=parseClock(a),e=parseClock(b);
    if((a&&s==null)||(b&&e==null))return null;
    if(e!=null&&e<=(s||0))return null;
    list.push({start:s||0,...(e!=null?{end:e}:{})});
  }
  const next={...(meta||{})};delete next.range;delete next.ranges;
  const norm=rangesOf({ranges:list});
  if(norm.length)next.ranges=norm.map(r=>({start:r.start,...(r.end!=null?{end:r.end}:{})}));
  return next;
}
// תאימות: טווח יחיד
export function metaWithRange(meta,startTxt,endTxt){return metaWithRanges(meta,[[startTxt,endTxt]]);}
