// בדיקה סופית בקול: אוספת מהתמליל את הפסקאות המסומנות ומסדרת אותן לפי זמן ההקלטה.
// פסקה מסומנת = "לבדיקה" (data-spchk, צהוב), דובר לא בטוח (data-spun, כתום) או מילה חשודה שנלמדה (mark.lrn-f).
// הלוגיקה הטהורה כאן (נבדקת ב-tests/finalcheck.test.js), והחיבור לעורך ולנגן ב-components/work/FinalCheck.js.

export const LEAD_OPTIONS=[3,5,8,10];
export const DEFAULT_LEAD=5;
export const MAX_PLAY=45;   // תקרה להשמעה של פסקה אחת, שניות

// סיבות הסימון של פסקה אחת. info = {chk, unsure, words}
export function reasonsOf({chk,unsure,words}){
  const r=[];
  if(unsure)r.push({kind:'unsure',label:'דובר לא בטוח'});
  if(chk)r.push({kind:'chk',label:'לבדיקה'+(typeof chk==='string'&&chk.trim()?': '+chk.trim():'')});
  const ws=[...new Set((words||[]).map(w=>String(w).trim()).filter(Boolean))];
  if(ws.length)r.push({kind:'word',label:'מילה חשודה: '+ws.join(', ')});
  return r;
}

// פריטים ממוינים לפי זמן. כל פריט {t, end, ...}. פריטים בלי זמן נשארים בסדר המסמך אחרי הקודם להם
export function sortItems(items){
  return items.map((x,i)=>({x,i})).sort((a,b)=>(a.x.t-b.x.t)||(a.i-b.i)).map(o=>o.x);
}

// איפה מתחילה ונגמרת ההשמעה של פריט: lead שניות לפני הפסקה, עד תחילת הפסקה הבאה (לא יותר מ-MAX_PLAY)
export function windowOf({t,end},lead=DEFAULT_LEAD,minT=0){
  const start=Math.max(minT,(t||0)-lead);
  let stop=end!=null&&end>t?end:t+10;
  stop=Math.min(stop,Math.max(t+MAX_PLAY,start+1));
  return {start,stop:Math.max(stop,start+1)};
}

// סיכום בסוף הבדיקה
export function summaryText({ok,fixed,skipped,total}){
  if(!total)return 'אין סימונים לבדיקה.';
  const parts=[];
  if(ok)parts.push(`${ok} אושרו`);if(fixed)parts.push(`${fixed} תוקנו`);if(skipped)parts.push(`${skipped} נדלגו`);
  return `הבדיקה הסופית הסתיימה: ${parts.join(', ')||'לא נעשה דבר'} (מתוך ${total}).${skipped?' הפסקאות שנדלגו נשארו מסומנות.':' הכול נבדק.'}`;
}
