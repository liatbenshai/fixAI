import {pad2} from './engineUtil.js';
// פרמטרי הכללים וצורת התאריך. הועבר מ-engine.js בלי שינוי.
/* ---------- פרמטרים של הכללים (נקבעים במסך ההגדרות) ----------
   ברירות המחדל זהות בדיוק לכללי הבית, כך שבלי שינוי התוצאה לא משתנה */
export const DEFAULT_PARAMS={
  dateSep:'.',        // מפריד בתאריך: . או / או -
  dateYear:2,         // שנה בשתי ספרות (26) או בארבע (2026)
  datePrefixDash:true,// ב-15.09.26 (עם מקף אחרי התחילית)
  timePad:true,       // 03:30 או 3:30
  clockWords:true,    // שש וחצי ← 06:30, רבע לשש ← 05:45 (בלי הכרעה בין בוקר לערב)
  numMin:10,          // מספרים עד המספר הזה נשארים במילים
  thousands:true,     // פסיק אלפים: 5,000
  ellipsisTo:',',     // מה ייכנס במקום שלוש נקודות
  keepExclaim:false,  // להשאיר סימן קריאה בסוף שורה
  quoteChar:"'",      // סימן לציטוט
  crossText:'(מדברים יחד- לא ניתן לפענח חד משמעית מה שנאמר)', // רק כאשר קושי בפענוח סומן במפורש
  unclearText:'[לא ברור]'
};
// הפרמטרים של ההרצה הנוכחית: runPipeline קובע אותם בתחילת כל הרצה
export const state={RP:{...DEFAULT_PARAMS},yearInput:''};
export const fmtDate=(d,m,y)=>pad2(d)+state.RP.dateSep+pad2(m)+state.RP.dateSep+(+state.RP.dateYear===4?String(y<100?2000+y:y):pad2(y%100));
