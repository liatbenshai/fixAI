// כלים קטנים שהמנוע משתמש בהם: מילוט, סימונים זמניים והפעלה על טקסט מחוץ לסוגריים. הועבר מ-engine.js בלי שינוי.
export const escRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// צירוף של כמה מילים: כל רווח (גם קשיח) מתאים לכל רווח
export const escPhrase=s=>String(s).trim().split(/\s+/).map(escRe).join('[\\s\u00a0\u200e\u200f\u2066-\u2069]+');
export const escHtml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export const TS_RE=/[\(\[]\s*\d{1,2}(?::\d{1,2}){1,2}\s*[\)\]]\s*:?\s*/g;
// סימונים זמניים בטקסט: צהוב (תיקון אוטומטי), אדום (מילה רגישה), סגירה
export const MK_OPEN='⁦', MK_KW='⁨', MK_CLOSE='⁩';
export const stripMk=s=>s.replace(/[⁦⁨⁩]/g,'');
// הפעלת פונקציה רק על הטקסט שמחוץ לסוגריים עגולים
export function outsideParens(s,fn){return s.split(/(\([^()]*\))/).map((seg,i)=>i%2?seg:fn(seg)).join('');}
// הפעלת פונקציה רק על הטקסט שמחוץ לסימונים קיימים
export function outsideMarks(s,fn){return s.split(/([⁦⁨][^⁩]*⁩|\uE000[^\uE002]*\uE002)/).map((seg,i)=>i%2?seg:fn(seg)).join('');}
export const pad2=n=>String(n).padStart(2,'0');
