// פסקה בלי שם דובר שאינה כותרת או הערה היא המשך של הדובר שלפניה (Tab פעמיים, Shift+Enter, Enter בלי דובר אחר):
// היא יורשת אותו (cont:true, השם לא חוזר בתצוגה ובייצוא), כדי שייצוא, למידה ובדיקות לא יתייחסו אליה כאל פסקה בלי דובר. פסקה לפני הדובר הראשון נשארת בלי דובר.
export function inheritSpeakers(paras){
  let cur=null;
  return paras.map(p=>{
    if(p.speaker){cur=p.speaker;return p;}
    if(!cur||p.tag||p.h||!String(p.text||'').trim())return p;
    return {...p,speaker:cur,cont:true};
  });
}
