// קיצורי מקלדת: רשימה אחת של כל הפעולות, ברירות המחדל של ליאת, וזיהוי כפילויות.
// settings.shortcuts = {מזהה: [צירופים]} שומר רק מה ששונה. צירוף נכתב "Ctrl+Shift+Alt+מקש", כשספרות ואותיות לפי e.code
// (Digit4, KeyH) כדי שיעבדו גם כשהמקלדת בעברית.

export const SHORTCUTS=[
  // [id, תווית, קבוצה, ברירת מחדל]
  ['ac','הוספה להחלפה האוטומטית','מסך העבודה',['F8','Ctrl+Digit4']],
  ['teach','לימוד תיקון מילה','מסך העבודה',['Ctrl+Digit5']],
  ['nameSpeaker','שם לדובר של הפסקה','מסך העבודה',['F9']],
  ['fixBack','תיקון דובר לאחור','מסך העבודה',['F10']],
  ['markUnsure','סימון דובר לא בטוח','מסך העבודה',['F6']],
  ['markVerified','סימון דובר מאומת (בטוחה בו)','מסך העבודה',['Shift+F6','Alt+KeyA']],
  ['visualNote','הערה חזותית','מסך העבודה',['F7']],
  ['note','הערה חופשית','מסך העבודה',['Alt+Digit0']],
  ['zoomIn','הגדלת התצוגה (כמו בוורד)','מסך העבודה',['Ctrl+=','Ctrl+Shift++']],
  ['zoomOut','הקטנת התצוגה','מסך העבודה',['Ctrl+-']],
  ['zoomReset','תצוגה של 100%','מסך העבודה',['Ctrl+Digit0']],
  ['find','חיפוש והחלפה','מסך העבודה',['Ctrl+KeyH']],
  ['save','שמירה מיידית','כללי',['Ctrl+KeyS']],
  ['loopA','לולאה: סימון תחילת הקטע','נגן',['Alt+KeyZ']],
  ['loopB','לולאה: סימון סוף הקטע','נגן',['Alt+KeyX']],
  ['loopToggle','לולאה: הפעלה וכיבוי','נגן',['Alt+KeyC']],
  ['audioSpeech','הגברת דיבור (הפעלה וכיבוי)','נגן',['Alt+KeyV']],
  ['audioClean','ניקוי רעשים (הפעלה וכיבוי)','נגן',['Alt+KeyB']],
  ['slowToggle','האטה זמנית בקטע קשה (הפעלה וכיבוי)','נגן',['Alt+KeyS']],
  ['wordHi','הדגשת המילה המושמעת (הפעלה וכיבוי)','נגן',['Alt+KeyH']],
  ['markPos','סימון: המילה בסמן נשמעת עכשיו בהקלטה','נגן',['Alt+KeyY']],
  ['markPosClear','מחיקת הסימונים הידניים בפסקה','נגן',['Alt+Shift+KeyY']],
  ['soloToggle','רק הדובר הנוכחי (הפעלה וכיבוי)','נגן',['Alt+KeyD']],
  ['spkNext','הקטע הבא של אותו דובר','נגן',['Alt+KeyN']],
  ['spkPrev','הקטע הקודם של אותו דובר','נגן',['Alt+KeyM']],
  ['trackNext','מעבר בין ההקלטה הראשית לגיבויים','נגן',['Alt+KeyQ']],
  ['trackMain','חזרה להקלטה הראשית','נגן',['Alt+KeyW']],
  ['finalStart','בדיקה סופית בקול: התחלה','בדיקה סופית',['Alt+KeyF']],
  ['finalOk','בדיקה סופית: נכון (מסיר את הסימון)','בדיקה סופית',['Enter']],
  ['finalFix','בדיקה סופית: תקני (פותח לעריכה)','בדיקה סופית',['KeyE']],
  ['finalSkip','בדיקה סופית: דלגי (הסימון נשאר)','בדיקה סופית',['KeyS']],
  ['finalReplay','בדיקה סופית: להשמיע שוב','בדיקה סופית',['KeyR']],
  ['pedalPlay','הפעלה ועצירה (במקום פדל)','מקשים במקום פדל',['F4']],
  ['pedalBack','אחורה (במקום פדל)','מקשים במקום פדל',['F2']],
  ['pedalFwd','קדימה (במקום פדל)','מקשים במקום פדל',['F3']],
];
// מקשים שקבועים בקוד ולא ניתנים לשינוי כאן, כדי שיופיעו במסך ויתנגשו נכון
export const FIXED=[
  ['Alt+Digit1..9','הוספת תגית לפי מספרה'],
  ['Ctrl+Shift+Digit1..9','דגימת קול של דובר'],
  ['Ctrl+Shift+Digit0','דגימת הדובר הבא'],
];
const LEGACY_PEDAL={pedalPlay:'play',pedalBack:'back',pedalFwd:'fwd'};
const FIXED_RE=[/^Alt\+Digit[1-9]$/,/^Ctrl\+Shift\+Digit[0-9]$/];

export const comboOf=e=>{
  const c=e.code||'';
  const base=/^(Digit\d|Key[A-Z])$/.test(c)?c:e.key;
  if(!base||/^(Control|Shift|Alt|Meta)$/.test(base))return '';
  return [(e.ctrlKey||e.metaKey)&&'Ctrl',e.altKey&&'Alt',e.shiftKey&&'Shift',base.length===1?base.toUpperCase():base].filter(Boolean).join('+');
};
export const showCombo=c=>c.replace(/Digit(\d)/,'$1').replace(/Key([A-Z])/,'$1').replace('Arrow','');

export const defaultsOf=(id,settings)=>{
  const d=(SHORTCUTS.find(s=>s[0]===id)||[])[3]||[];
  const lk=LEGACY_PEDAL[id];const old=lk&&((settings&&settings.player&&settings.player.keys)||{})[lk];
  return old?[old.length===1?old.toUpperCase():old]:d;
};
export const combosOf=(settings,id)=>{
  const o=settings&&settings.shortcuts&&settings.shortcuts[id];
  return Array.isArray(o)?o:defaultsOf(id,settings);
};
export const isCustom=(settings,id)=>!!(settings&&settings.shortcuts&&Array.isArray(settings.shortcuts[id]));
export const matches=(settings,id,e)=>{const c=comboOf(e);return !!c&&combosOf(settings,id).includes(c);};

// {צירוף: [תוויות הפעולות שמשתמשות בו]} רק לצירופים שיש בהם יותר מפעולה אחת
export function conflicts(settings){
  const m={};
  for(const [id,label] of SHORTCUTS)for(const c of combosOf(settings,id))(m[c]=m[c]||[]).push(label);
  return Object.fromEntries(Object.entries(m).filter(([,v])=>v.length>1));
}
// מי כבר משתמש בצירוף (חוץ מהפעולה id), כולל הקבועים. null אם פנוי
export function takenBy(settings,id,combo){
  const s=SHORTCUTS.find(x=>x[0]!==id&&combosOf(settings,x[0]).includes(combo));
  if(s)return s[1];
  if(FIXED_RE[0].test(combo))return FIXED[0][1];
  if(FIXED_RE[1].test(combo))return FIXED[1][1];
  return null;
}
