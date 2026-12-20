// דגימת קול לכל דובר: קטע קצר של פסקה שהדובר שלה ודאי, להשמעה בלחיצה בלי לחפש בהקלטה.
// לא מנחשים: נבחרות רק פסקאות שאינן מסומנות "לבדיקה". פסקה שהדובר נקבע בה ידנית (או בפנייה בשם שאושרה) קודמת לכל אחרת.
// lines = [{speaker, man, chk, t, text}] לפי סדר התמליל. end = משך ההקלטה (אם ידוע)
export const SAMPLE_MIN=3, SAMPLE_MAX=8, SAMPLE_GOAL=6;
const generic=n=>/^(?:speaker|דובר|דוברת)\s*\d*$/i.test(String(n||'').trim());

// הקטע של פסקה i: מתחילת הפסקה עד SAMPLE_MAX שניות, לא מעבר לפסקה הבאה. null אם אין לו זמן או הוא קצר מדי
export function windowOf(lines,i,end){
  const l=lines[i];if(!l||l.t==null)return null;
  let nxt=null;for(let k=i+1;k<lines.length;k++){if(lines[k].t!=null&&lines[k].t>l.t){nxt=lines[k].t;break;}}
  const lim=nxt!=null?nxt:(end!=null?end:l.t+SAMPLE_MAX);
  const e=Math.min(l.t+SAMPLE_MAX,lim);
  if(e-l.t<SAMPLE_MIN)return null;
  return {t:Math.round(l.t*10)/10,e:Math.round(e*10)/10};
}
// הציון של פסקה כמועמדת: ידנית גוברת, אחריה אורך קרוב ל-SAMPLE_GOAL ומספיק מילים
function score(l,w){
  const words=String(l.text||'').trim().split(/\s+/).filter(Boolean).length;
  if(words<5)return -1;
  return (l.man?100:0)+10-Math.abs((w.e-w.t)-SAMPLE_GOAL)-(words>40?3:0);
}
// בוחר דגימה לכל דובר. existing = {שם: {t,e,pin}}: דגימה שנקבעה ידנית (pin) לא משתנה
export function pickSamples(lines,end,existing={}){
  const best={};
  lines.forEach((l,i)=>{
    if(!l.speaker||l.chk)return;
    if(generic(l.speaker)&&!l.man)return;
    const w=windowOf(lines,i,end);if(!w)return;
    const s=score(l,w);if(s<0)return;
    if(!best[l.speaker]||s>best[l.speaker].s)best[l.speaker]={s,t:w.t,e:w.e,m:!!l.man};
  });
  const out={};
  Object.keys(existing).forEach(n=>{if(existing[n]&&existing[n].pin)out[n]=existing[n];});
  Object.keys(best).forEach(n=>{if(!out[n])out[n]={t:best[n].t,e:best[n].e,m:best[n].m};});
  return out;
}
// דגימה שליאת בחרה בעצמה: מהפסקה i של הדובר (אם יש בה זמן), או ממקום ההשמעה
export function pinFromLine(lines,i,end){
  const w=windowOf(lines,i,end);return w?{...w,m:true,pin:true}:null;
}
export function pinFromTime(t,end){
  if(t==null)return null;const s=Math.max(0,Math.round(t*10)/10);
  return {t:s,e:Math.round((end!=null?Math.min(end,s+SAMPLE_GOAL):s+SAMPLE_GOAL)*10)/10,m:true,pin:true};
}
// דגימה תקפה להשמעה
export const okSample=s=>!!s&&typeof s.t==='number'&&typeof s.e==='number'&&s.e>s.t;

// האם הדגימה עדיין של הדובר: הפסקה שבה היא מתחילה צריכה להיות עדיין של הדובר הזה ולא מסומנת "לבדיקה".
// אחרי החלפה, איחוד או זיהוי מחדש הפסקאות עוברות לדוברים אחרים, והדגימה שנבחרה קודם כבר לא שלו
export function sampleStillValid(lines,name,s){
  if(!okSample(s))return false;
  let at=-1;
  for(let i=0;i<lines.length;i++){if(lines[i].t!=null&&lines[i].t<=s.t+0.15)at=i;else if(lines[i].t!=null&&lines[i].t>s.t+0.15)break;}
  if(at<0)return false;
  // כל הפסקאות שהקטע נוגע בהן צריכות להיות של הדובר
  for(let i=at;i<lines.length&&(lines[i].t==null||lines[i].t<s.e-0.3);i++){
    if(lines[i].t!=null&&i>at&&lines[i].t<=s.t)continue;
    if(lines[i].speaker!==name||lines[i].chk)return false;
  }
  return true;
}
