// מילון עברי: רשימת מילים מתוך כתוביות (FrequencyWords, OpenSubtitles 2018, CC-BY-SA 4.0),
// מילים שהופיעו לפחות 8 פעמים. נטען פעם אחת מ-/he-words.txt (כ-1MB דחוס) ונשמר במטמון של הדפדפן.
// משמש כדי לא לסמן כ"חשודה" מילה תקינה (כאן, נעשה, בעת), וכדי למצוא מילים שאינן במילון.
let SET=null,P=null;
export function loadDict(){
  if(SET)return Promise.resolve(SET);
  if(typeof fetch==='undefined')return Promise.resolve(null);
  if(!P)P=fetch('/he-words.txt').then(r=>r.ok?r.text():'').then(t=>{if(!t)return null;SET=new Set(t.split('\n').filter(Boolean));return SET;}).catch(()=>{P=null;return null;});
  return P;
}
export const dictReady=()=>!!SET;
// מילים שליאת סימנה "תקינה" (settings.okWords): נחשבות תקינות תמיד
const OK=new Set();
export function addOkWords(list){(list||[]).forEach(w=>w&&OK.add(String(w).trim()));}
export const isOk=w=>OK.has(String(w||'').trim());
// לבדיקות: טעינה ישירה מטקסט
export function setDict(text){SET=new Set(String(text).split('\n').filter(Boolean));}
const clean=w=>String(w||'').replace(/[״]/g,'"').replace(/[׳]/g,"'").replace(/^[^א-ת]+|[^א-ת'"]+$/g,'');
// true: מילה עברית תקינה, false: לא נמצאה, null: המילון עוד לא נטען או שזו לא מילה עברית
export function isWord(w){
  if(OK.has(String(w||'').trim()))return true;
  if(!SET)return null;
  const c=clean(w);if(OK.has(c))return true;if(!c||!/^[א-ת'"]+$/.test(c))return null;
  if(SET.has(c))return true;
  // תחיליות: ו, ה, ב, כ, ל, מ, ש (עד שלוש), למשל "ובמועצת"
  // סדר התחיליות בעברית: ו, ואז ש, ואז כ/ל/ב/מ, ואז ה. מה שנשאר לא מתחיל ב-ו (אחרת "מועץ" = מ+ועץ)
  const m=c.match(/^(ו?)(ש?)([כלבמ]?)(ה?)(.{2,})$/);
  if(!m)return false;
  const pre=m[1]+m[2]+m[3]+m[4];
  for(let k=1;k<=pre.length;k++){const rest=c.slice(k);if(rest.length>=2&&!(k<pre.length+1&&rest[0]==='ו'&&k>0)&&SET.has(rest))return true;}
  return false;
}

// מקום המילה ברשימה (קטן = שכיח יותר). -1: לא במילון
let RANK=null,RANK_SET=null;
export function rankOf(w){
  if(!SET)return -1;
  if(RANK_SET!==SET){RANK=new Map();let i=0;for(const x of SET)RANK.set(x,i++);RANK_SET=SET;}
  const r=RANK.get(clean(w));return r==null?-1:r;
}
// האם המילה במילון בדיוק כמו שהיא (בלי לפרק תחילית)
export const inDict=w=>!!SET&&SET.has(clean(w));
