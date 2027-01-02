'use client';
import {clock} from '../../lib/range.js';

function explanation(t){
  switch(t.status){
    case 'self-address': return 'הפנייה תואמת לשמו של הדובר עצמו; לא מסיקים ממנה זהות או סדר דיבור.';
    case 'ambiguous-name': return 'השם אינו ממופה למשתתף יחיד — אין הצעת זיהוי.';
    case 'supported': return 'רמז הרצף נתמך בראיה עצמאית, אך אינו אימות נוסף.';
    case 'intervening': return `לפני ${t.name} זוהה דובר אחר (${t.actual}). ייתכן שזהו דובר ביניים; ההזמנה נשארת פתוחה.`;
    case 'possible': return 'אפשרות בלבד — אין ראיה עצמאית המאשרת שזהו האדם שדיבר.';
    case 'unconfirmed-before-target': return 'בהמשך נמצא מקטע התואם למוזמן. אין להסיק מכך שזהו גם הדובר כאן.';
    case 'superseded': return 'הופיעה הזמנה חדשה לפני שנמצאה התאמה עצמאית.';
    case 'closed': return 'הופיעה תודה למוזמן לפני שהתאפשר אימות הרצף.';
    case 'expired': return 'חלון הבדיקה הסתיים בלי התאמה עצמאית.';
    default: return 'לא נמצאה התאמה עצמאית בטווח הבדיקה.';
  }
}
const labels={thanked:'תודה לאחר דיבור','thanks-source':'פנייה בדברי תודה',invited:'רשות דיבור קודמת','invite-source':'מתן רשות דיבור'};
export default function TurnEvidence({turns,index,file,playing,listen}){
  if(!turns?.length)return null;
  return <div style={{borderTop:'1px solid var(--border,#ddd)',paddingTop:5,marginTop:4}}>
    <b>רצף השיחה — רמזים, לא אימות</b>
    {turns.map((t,j)=><div key={j}>
      <span>{labels[t.kind]} · {t.name||t.observed} · {explanation(t)}</span>
      {t.intervening>0&&<span className="hint"> נמצאו {t.intervening} מקטעים של דוברים אחרים לפני המוזמן.</span>}
      <div className="row">
        <span className="hint">{clock(t.time)} · ״{t.text}״</span>
        {file&&t.from!==index&&Number.isFinite(t.time)&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>listen('turn'+index+'-'+j,t.time)}>{playing==='turn'+index+'-'+j?'⏹':'▶'} השמעת הרמז</button>}
      </div>
    </div>)}
  </div>;
}
