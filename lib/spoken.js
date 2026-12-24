// ניסוחי דיבור שליאת קבעה: "נכון?" אחרי פסיק, "כאילו" בין פסיקים, וואטסאפ באנגלית. משותף למנוע (טקסט AI) ולהקלדה
const L='[א-תA-Za-z\\d\'"״׳]';
// וואטסאפ (גם כתיב ווטסאפ/וואצאפ) ← WhatsApp. עם תחילית: בוואטסאפ ← ב-WhatsApp (מקף צמוד)
const WA_RE=new RegExp('(?<!'+L+')([והבכלמש]{0,3})(?:וואטסאפ|ווטסאפ|וואטסאפּ|וואצאפ|ווצאפ|וואטס אפ)(?!'+L+')','g');
export const fixWhatsApp=s=>s.replace(WA_RE,(m,p)=>p?p+'-WhatsApp':'WhatsApp');
// "זה ככה. נכון?" ← "זה ככה, נכון?". "נכון?" בתחילת הפסקה נשאר
export const fixNachon=s=>s.replace(/([^\s.!?:;,(][^\s]*?)\s*[.!]\s+(נכון\s*\?)/g,'$1, $2').replace(/([^\s.!?:;,(])\s+(נכון\s*\?)/g,'$1, $2');
// "כאילו" תמיד עם פסיק לפניה ואחריה (חוץ מתחילת/סוף משפט)
export function fixKaylu(s){
  s=s.replace(new RegExp('([^\\s,.?!:;(\\-])\\s+(?=כאילו(?!'+L+'))','g'),'$1, ');
  s=s.replace(new RegExp('(?<!'+L+')(כאילו)(?=\\s+[^\\s,.?!:;)])','g'),'$1,');
  return s;
}
// אות יחס צמודה למילה לועזית (בWhatsApp, הiPhone, וPDF) ← עם מקף צמוד: ב-WhatsApp. מכל מקור: תיקון אוטומטי, כלל נלמד, הקלדה
export const glueLatin=s=>s.replace(/(?<![א-תA-Za-z\d'"״׳-])([והבכלמש]{1,5})(?=[A-Za-z])/g,'$1-');
export const fixSpoken=s=>glueLatin(fixKaylu(fixNachon(fixWhatsApp(s))));
