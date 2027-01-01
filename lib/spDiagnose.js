// אבחון טעויות זיהוי דוברים, בלי קריאות ל-Claude: על תוצאה שמורה של בדיקה (snap) מול הנוסח הסופי של העבודה.
// כל פסקה שגויה מקבלת סיבה אחת (לפי סדר עדיפות), ולכל סיבה יש ספירה, דוגמאות ופתרון מוצע.
import {pairSnap} from './spSnap.js';
import {normW} from './recorderSheet.js';

const GENERIC=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
const nm=s=>String(s||'').replace(/\s+/g,' ').trim();
export const CAUSES={
  weakMatch:{label:'התאמה לא אמינה (פסקה של מילה או שתיים)',fix:'זו בעיית מדידה ולא של הזיהוי: לא לספור פסקאות כאלה, או להצמיד לפי זמן.'},
  merged:{label:'איחוד שורות: בסופי פסקה אחת, והמערכת שייכה את חלקיה לאנשים שונים',fix:'לא לשנות את הזיהוי. בפסקה מאוחדת לסמן את הפסקה לבדיקה, או למדוד לפי השורה הראשונה בלבד.'},
  fillMixed:{label:'הושלם לפי תווית שמערבבת כמה אנשים',fix:'להפסיק להשלים לפי תווית כשהיא מערבבת (לפי מה שהוכח בשאר העבודה), ולהשאיר ריק.'},
  fill:{label:'הושלם לפי תווית (התווית נראית תקינה, הפסקה הזו חריגה)',fix:'להשלים רק פסקאות ארוכות, ופסקה קצרה להשאיר ריקה או צהובה.'},
  sheet:{label:'שיוך לפי דף המקליט שגוי',fix:'לבדוק את מפת המספרים בדף (מספר דובר ← שם), או את ההתאמה של הפסקה לשורה בדף.'},
  prev:{label:'הוצמדה לדובר של הפסקה הקודמת (החלפת דובר לא זוהתה)',fix:'להוסיף להנחיה: אחרי שאלה או פנייה, ההחלפה כמעט תמיד מתרחשת. לא להמשיך את הדובר הקודם בלי ראיה.'},
  next:{label:'הוצמדה לדובר של הפסקה הבאה (החלפה מוקדמת מדי)',fix:'סימן להסטת גבול בין דוברים: לבדוק שורות קצרות ב"מעברים".'},
  labelMixed:{label:'תווית התוכנה מערבבת כמה אנשים, והזיהוי הלך אחריה',fix:'להוריד משקל של התווית בתווית שמערבבת, ולדרוש ראיה בטקסט.'},
  addr:{label:'פנייה בשם שהובנה לא נכון (הנימוק מצטט פנייה)',fix:'להבהיר בהנחיה: הנפנה הוא הדובר הבא, לא מי שפונה, ובפנייה בגוף שלישי אין ראיה.'},
  short:{label:'פסקה קצרה (תשובה, הסכמה, "כן")',fix:'בפסקה קצרה בלי ראיה להשאיר צהוב או ריק, ולקבוע לפי מבנה השיחה בלבד.'},
  other:{label:'סיבה אחרת (לא סווגה)',fix:'לבדוק בדוגמאות.'},
};
const causeOrder=['weakMatch','merged','fillMixed','fill','sheet','prev','next','labelMixed','addr','short','other'];

export function diagnose(snap,paras){
  const all=pairSnap(snap,paras).filter(x=>!x.fixed);
  const assigned=all.filter(x=>!GENERIC.test(x.was));
  const unassigned=all.filter(x=>GENERIC.test(x.was));
  // לכל תווית תוכנה: מי הדובר הסופי בפועל, ובאיזה אחוז
  const labStat={};
  all.forEach(x=>{const l=x.lab||'';const m=labStat[l]||(labStat[l]={n:0,by:{}});m.n++;m.by[x.now]=(m.by[x.now]||0)+1;});
  Object.values(labStat).forEach(m=>{const e=Object.entries(m.by).sort((a,b)=>b[1]-a[1]);m.top=e[0][0];m.share=e[0][1]/m.n;m.people=e.length;});
  const mixed=l=>{const m=labStat[l||''];return !!m&&m.n>=8&&m.share<0.85;};
  // פסקה סופית שמכילה כמה שורות גולמיות עם שיוך שונה
  const byQ={};assigned.forEach(x=>{(byQ[x.q]||(byQ[x.q]=new Set())).add(x.was);});
  const count={};const ex={};const wrong=assigned.filter(x=>x.was!==x.now);
  const freq={};assigned.forEach(x=>{freq[x.was]=(freq[x.was]||0)+1;});
  const topPerson=Object.entries(freq).sort((a,b)=>b[1]-a[1])[0];
  wrong.forEach(x=>{
    let c;
    if(x.len<=2)c='weakMatch';
    else if(byQ[x.q]&&byQ[x.q].size>1)c='merged';
    else if(x.cat===3)c=mixed(x.lab)?'fillMixed':'fill';
    else if(/דף המקליט/.test(x.why))c='sheet';
    else if(x.was===x.prevSp)c='prev';
    else if(x.was===x.nextSp)c='next';
    else if(mixed(x.lab))c='labelMixed';
    else if(/פנו|פנייה|פנית|בשם/.test(x.why))c='addr';
    else if(x.len<=3)c='short';
    else c='other';
    count[c]=(count[c]||0)+1;
    const l=ex[c]||(ex[c]=[]);if(l.length<3)l.push({text:normW(x.text).slice(0,12).join(' '),was:x.was,now:x.now,why:x.why,cat:x.cat});
  });
  const causes=causeOrder.filter(c=>count[c]).map(c=>({id:c,...CAUSES[c],n:count[c],examples:ex[c]})).sort((a,b)=>b.n-a.n);
  // פסקאות בלי שיוך: כמה מהן היו נפתרות לפי התווית אילו התווית הייתה נקייה (תקרה תיאורטית, לפי הנוסח הסופי)
  let fixable=0;unassigned.forEach(x=>{const m=labStat[x.lab||''];if(m&&m.share>=0.85&&m.top===x.now)fixable++;});
  const topBias=topPerson?{name:topPerson[0],n:topPerson[1],wrong:wrong.filter(x=>x.was===topPerson[0]).length}:null;
  const labels=Object.entries(labStat).filter(([l])=>l&&!GENERIC.test('')).map(([l,m])=>({label:l,n:m.n,top:m.top,share:Math.round(100*m.share),people:m.people})).sort((a,b)=>b.n-a.n).slice(0,8);
  return {assigned:assigned.length,wrong:wrong.length,unassigned:unassigned.length,causes,unassignedFixable:fixable,topBias,labels};
}
