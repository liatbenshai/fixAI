// דגימת קול לכל דובר: קטע קצר של פסקה שהדובר שלה ודאי, להשמעה בלחיצה בלי לחפש בהקלטה.
// לא מנחשים: נבחרות רק פסקאות שאינן מסומנות "לבדיקה". פסקה שהדובר נקבע בה ידנית (או בפנייה בשם שאושרה) קודמת לכל אחרת.
// lines = [{speaker, man, chk, t, text}] לפי סדר התמליל. end = משך ההקלטה (אם ידוע)
export const SAMPLE_MIN=3, SAMPLE_MAX=8, SAMPLE_GOAL=6;
const generic=n=>/^(?:speaker|דובר|דוברת)\s*\d*$/i.test(String(n||'').trim());

// הקטע של פסקה i: מתחילת הפסקה עד SAMPLE_MAX שניות, לא מעבר לפסקה הבאה. null אם אין לו זמן או הוא קצר מדי
export function windowOf(lines,i,end,min=SAMPLE_MIN){
  const l=lines[i];if(!l||l.t==null)return null;
  let nxt=null;for(let k=i+1;k<lines.length;k++){if(lines[k].t!=null&&lines[k].t>l.t){nxt=lines[k].t;break;}}
  const lim=nxt!=null?nxt:(end!=null?end:l.t+SAMPLE_MAX);
  const e=Math.min(l.t+SAMPLE_MAX,lim);
  if(e-l.t<min)return null;
  return {t:Math.round(l.t*10)/10,e:Math.round(e*10)/10};
}
// בוחר דגימה לכל דובר שיש לו לפחות פסקה אחת עם זמן שאינה מסומנת "לבדיקה". לא מנחשים: פסקה לבדיקה לא משמשת אף פעם.
// דרגות: 2 = פסקה ארוכה מספיק (5 מילים ו-3 שניות), 1 = פסקה קצרה (לפחות שנייה), 0 = דובר כללי (Speaker 1) בלי תיקון ידני.
// בכל דרגה תיקון ידני קודם. existing = {שם: {t,e,pin}}: דגימה שנקבעה ידנית (pin) לא משתנה
export function pickSamples(lines,end,existing={}){
  const best={};
  lines.forEach((l,i)=>{
    if(!l.speaker||l.chk)return;
    const w=windowOf(lines,i,end,1);if(!w)return;
    const d=w.e-w.t,words=String(l.text||'').trim().split(/\s+/).filter(Boolean).length;
    const sure=l.man||l.ver;
    const tier=generic(l.speaker)&&!sure?0:(words>=5&&d>=SAMPLE_MIN?2:1);
    const sc=tier*1000+(sure?100:0)+10-Math.abs(d-SAMPLE_GOAL)-(words>40?3:0);
    if(!best[l.speaker]||sc>best[l.speaker].s)best[l.speaker]={s:sc,t:w.t,e:w.e,m:!!sure,q:tier};
  });
  const out={};
  Object.keys(existing).forEach(n=>{if(existing[n]&&existing[n].pin)out[n]=existing[n];});
  Object.keys(best).forEach(n=>{if(!out[n])out[n]={t:best[n].t,e:best[n].e,m:best[n].m,q:best[n].q};});
  return out;
}
// למה אין דגימה לדובר: הסבר קצר לליאת
export function whyNone(lines,name){
  const mine=lines.filter(l=>l.speaker===name);
  if(!mine.length)return `אין פסקאות של "${name}" בתמליל.`;
  if(!mine.some(l=>l.t!=null))return `לפסקאות של "${name}" אין זמן בהקלטה (למשל פסקאות שהוקלדו ביד), ולכן אין ממה לגזור דגימה. ב-⋯ של הדובר אפשר לקבוע דגימה ממקום ההשמעה.`;
  if(mine.every(l=>l.chk))return `כל הפסקאות של "${name}" מסומנות "לבדיקה", כלומר הזיהוי שלהן לא ודאי, ולכן לא נבחר מהן קטע. ב-⋯ של הדובר אפשר לקבוע דגימה ממקום ההשמעה.`;
  return `הפסקאות של "${name}" קצרות מדי להשמעה (פחות משנייה עד הפסקה הבאה). ב-⋯ של הדובר אפשר לקבוע דגימה ממקום ההשמעה.`;
}

// דגימה שליאת בחרה בעצמה: מהפסקה i של הדובר (אם יש בה זמן), או ממקום ההשמעה
export function pinFromLine(lines,i,end){
  const w=windowOf(lines,i,end,1);return w?{...w,m:true,pin:true,k:'p'}:null;
}
export function pinFromTime(t,end){
  if(t==null)return null;const s=Math.max(0,Math.round(t*10)/10);
  return {t:s,e:Math.round((end!=null?Math.min(end,s+SAMPLE_GOAL):s+SAMPLE_GOAL)*10)/10,m:true,pin:true,k:'t'};
}
// דגימה תקפה להשמעה
export const okSample=s=>!!s&&typeof s.t==='number'&&typeof s.e==='number'&&s.e>s.t;

// האם הדגימה עדיין של הדובר: הפסקה שבה היא מתחילה צריכה להיות עדיין של הדובר הזה ולא מסומנת "לבדיקה".
// אחרי החלפה, איחוד או זיהוי מחדש הפסקאות עוברות לדוברים אחרים, והדגימה שנבחרה קודם כבר לא שלו
export function sampleStillValid(lines,name,s){
  if(!okSample(s))return false;
  // דגימה שליאת קבעה בעצמה מממקום ההשמעה: היא שמעה, ולכן היא נשארת עד שתחליף. לא בודקים אותה מול הפסקאות
  if(s.pin&&s.k==='t')return true;
  let at=-1;
  for(let i=0;i<lines.length;i++){if(lines[i].t!=null&&lines[i].t<=s.t+0.15)at=i;else if(lines[i].t!=null&&lines[i].t>s.t+0.15)break;}
  if(at<0)return false;
  // דגימה שנקבעה מפסקה: מספיק שהפסקה עצמה עדיין של הדובר
  if(s.pin&&s.k==='p')return lines[at].speaker===name;
  // כל הפסקאות שהקטע נוגע בהן צריכות להיות של הדובר
  for(let i=at;i<lines.length&&(lines[i].t==null||lines[i].t<s.e-0.3);i++){
    if(lines[i].t!=null&&i>at&&lines[i].t<=s.t)continue;
    if(lines[i].speaker!==name||lines[i].chk)return false;
  }
  return true;
}
