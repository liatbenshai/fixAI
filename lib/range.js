// תמלול חלקי: טווח זמן בהקלטה (work.meta.range = {start,end} בשניות). בלי טווח, כל ההקלטה מתומללת.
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
// הטווח התקף מתוך meta, או null: ההתחלה לפני הסוף, ולפחות אחד מהם מוגדר
export function rangeOf(meta){
  const r=meta&&meta.range;if(!r)return null;
  const start=r.start!=null&&r.start>0?+r.start:0;
  const end=r.end!=null&&r.end>0?+r.end:null;
  if(!start&&end==null)return null;
  if(end!=null&&end<=start)return null;
  return {start,end};
}
export function rangeNote(meta,dur){
  const r=rangeOf(meta);if(!r)return '';
  const end=r.end!=null?r.end:(dur||(meta&&meta.duration)||0);
  return 'לבקשת מזמין העבודה תומלל מנקודת זמן '+clock(r.start)+' עד נקודת זמן '+(end?clock(end):'סוף ההקלטה');
}
// מחזיר את meta החדש מהטקסט שהוקלד; null אם הקלט לא תקין
export function metaWithRange(meta,startTxt,endTxt){
  const s=parseClock(startTxt),e=parseClock(endTxt);
  if((String(startTxt).trim()&&s==null)||(String(endTxt).trim()&&e==null))return null;
  if(e!=null&&e<=(s||0))return null;
  const next={...(meta||{})};
  if(!s&&e==null)delete next.range;else next.range={start:s||0,...(e!=null?{end:e}:{})};
  return next;
}
