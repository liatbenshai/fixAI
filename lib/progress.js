'use client';
/* כמה מהעבודה נעשה, ותאריכי יעד. אחוז הביצוע = המקום האחרון בהקלטה מתוך האורך שלה (עבודה שהסתיימה = 100%) */
export const isDone=w=>w.status==='done';
export function durOf(w){const m=w.meta||{};return +m.duration||0;}
export function workPct(w){
  if(isDone(w))return 100;
  const m=w.meta||{};const d=durOf(w);const t=+(m.lastPos&&m.lastPos.t)||0;
  if(!d)return t?null:0;
  return Math.max(0,Math.min(99,Math.round(t/d*100)));
}
// כמה שניות הקלטה נשארו לתקן: האורך פחות המקום האחרון (null = האורך לא ידוע, 0 = הסתיימה)
export function remainSec(w){
  if(isDone(w))return 0;
  const d=durOf(w);if(!d)return null;
  return Math.max(0,d-Math.min(d,+((w.meta||{}).lastPos||{}).t||0));
}
// אחוז לתיקייה: לפי אורך ההקלטות, כך שקובץ ארוך שוקל יותר
export function folderStats(list,folder){
  const dur=list.reduce((a,w)=>a+durOf(w),0);
  const doneSec=list.reduce((a,w)=>a+(isDone(w)?durOf(w):Math.min(durOf(w),+((w.meta||{}).lastPos||{}).t||0)),0);
  const pct=dur?Math.round(doneSec/dur*100):(list.length?Math.round(list.filter(isDone).length/list.length*100):0);
  const dues=[folder&&folder.due,...list.filter(w=>!isDone(w)).map(w=>(w.meta||{}).due)].filter(Boolean).sort();
  const flags=list.reduce((a,w)=>a+(isDone(w)?0:+((w.meta||{}).openFlags)||0),0);
  return {n:list.length,dur,pct,remain:Math.max(0,dur-doneSec),due:dues[0]||'',flags};
}
// "עוד 3 ימים", "היום", "באיחור של יומיים"
export function dueInfo(iso){
  if(!iso)return null;
  const d=new Date(iso+'T00:00:00');if(isNaN(d))return null;
  const t=new Date();t.setHours(0,0,0,0);
  const days=Math.round((d-t)/864e5);
  const date=d.toLocaleDateString('he-IL',{day:'numeric',month:'numeric'});
  const n=Math.abs(days);const dd=n===1?'יום':n===2?'יומיים':n+' ימים';
  const txt=days===0?'היום':days===1?'מחר':days>0?'עוד '+dd:'באיחור של '+dd;
  return {date,days,txt,cls:days<0?'late':days<=2?'soon':''};
}

// זמן עבודה מול אורך ההקלטה: "1:20 ש'" ויחס "פי 2.3"
export const workSecOf=w=>+((w.meta||{}).workSec)||0;
export function fmtWork(sec){
  sec=Math.round(sec||0);if(sec<60)return sec?sec+' ש׳':'';
  const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60);
  return h?h+':'+String(m).padStart(2,'0')+' שעות':m+' דק׳';
}
export function workRatio(w){
  const d=durOf(w),s=workSecOf(w);
  return d&&s?Math.round(s/d*10)/10:null;
}
