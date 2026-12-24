// הערכת זמן של מילה בתוך פסקה. Timeless נותן חותמת זמן רק לתחילת כל קטע דובר, אז בתוך קטע ארוך המיקום מוערך.
// המשקל: כל אות שווה 1, ופסיק או סוף משפט מוסיפים הפסקה קצרה (כמו בדיבור אמיתי).
export function weight(s){
  let w=0;
  for(const ch of String(s||'')){
    if(ch==='.'||ch==='?'||ch==='!'||ch===':'||ch===';')w+=7;
    else if(ch===','||ch==='-'||ch==='–')w+=3;
    else if(!/[\u0591-\u05C7"'׳״()\[\]]/.test(ch))w+=1;
  }
  return w;
}
// לחיצה באמצע מילה נחשבת לתחילת המילה, כדי שההקלטה תתחיל ממנה ולא מהאות האמצעית
export function snapToWordStart(before,after){
  const m=/[^\s]+$/.exec(before);
  if(m&&after&&/^[^\s]/.test(after))return before.slice(0,before.length-m[0].length);
  return before;
}
