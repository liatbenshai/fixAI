// דוח שבועי: כמה תיקונים עשית בכל עבודה (אחרי העבודה של המערכת), ובהשוואה לשבוע הקודם.
// תיקון = מילה שהשתנתה בין מה שהמערכת הוציאה (baseline) לבין הנוסח הסופי (final). פחות תיקונים ל-1,000 מילים = המערכת חוסכת יותר עבודה.
import {tokens} from './learn.js';
import {diffTokens} from './diffTokens.js';

export function countEdits(baseline,final){
  const a=tokens(baseline),b=tokens(final);
  if(!a.length||!b.length)return null;
  let edits=0,rem=0,add=0;
  diffTokens(a,b).forEach(p=>{
    if(p.removed)rem+=p.count;else if(p.added)add+=p.count;
    else{edits+=Math.max(rem,add);rem=add=0;}
  });
  edits+=Math.max(rem,add);
  return {edits,words:b.length,per1000:Math.round(edits*10000/b.length)/10};
}
// תחילת השבוע (יום ראשון, 00:00 מקומי)
export function weekStart(d){const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-x.getDay());return x;}
const sum=(l,k)=>l.reduce((s,x)=>s+x[k],0);
const stat=l=>({jobs:l.length,edits:sum(l,'edits'),words:sum(l,'words'),per1000:sum(l,'words')?Math.round(sum(l,'edits')*10000/sum(l,'words'))/10:0});
/* jobs: [{name,baseline,final,created_at}], now: תאריך. מחזיר {thisWeek:{...,list}, lastWeek:{...}, change}
   change = שינוי באחוזים בתיקונים ל-1,000 מילים (שלילי = פחות תיקונים = טוב), או null כשאין בסיס להשוואה */
export function weeklyReport(jobs,now=new Date()){
  const t0=weekStart(now),l0=new Date(t0);l0.setDate(l0.getDate()-7);
  const cur=[],prev=[];
  (jobs||[]).forEach(j=>{
    const c=countEdits(j.baseline,j.final);if(!c)return;
    const d=new Date(j.created_at);const row={name:j.name||'ללא שם',...c,at:j.created_at};
    if(d>=t0)cur.push(row);else if(d>=l0)prev.push(row);
  });
  const a=stat(cur),b=stat(prev);
  return {thisWeek:{...a,list:cur},lastWeek:b,change:b.jobs&&a.jobs&&b.per1000?Math.round((a.per1000-b.per1000)*100/b.per1000):null};
}
