'use client';
const label=g=>g==='m'?'זכר':g==='f'?'נקבה':'לא ידוע';
export default function GenderEvidence({evidence:g,audio,index,file,playing,listen,onJump}){
  if(!g)return null;
  return <div style={{borderInlineStart:'3px solid var(--warn,#b78022)',paddingInlineStart:8,margin:'6px 0'}}>
    <b>בדיקת זכר/נקבה בעברית — חשד, לא תיקון</b>
    <div>מין המשויך לדובר: {label(g.assigned)}{g.verified?' · זהות הדובר אומתה ידנית':''}</div>
    {g.matched&&<div>התאמת קול לפרופיל מאומת: {g.matched} · {label(g.matchedGender)}</div>}
    {g.pitch?<div>תדר יסוד חציוני: {g.pitch.median}Hz · רמז קולי: {g.acoustic?label(g.acoustic)+' (ניסיוני, לא ודאי)':'טווח לא מכריע'}</div>:<div className="hint">אין מדידת תדר תקפה לפסקה זו.</div>}
    {!g.assigned&&g.acoustic&&<p className="hint">לא הוגדר מין ברשימת הדוברים; הרמז הקולי אינו משנה את הרשימה.</p>}
    {g.labelConflict&&<p className="hint">הקול מתאים לדובר אחר שמינו שונה. בדקי את שיוך הדובר לפני שינוי הטקסט.</p>}
    {g.voiceConflict&&<p className="hint">רמז התדר אינו תואם את המין המשויך. התדר לבדו אינו קובע מין או זהות.</p>}
    {g.contextConflict&&<p className="hint">ראיות נוספות מצביעות על משתתף ממין אחר: {g.context.filter(e=>e.gender!==g.expected).map(e=>e.name).join(", ")}. יש לברר את השיוך לפני תיקון.</p>}
    {g.mixed&&<p className="hint">נמצאו צורות משני המינים בגוף ראשון. ייתכן תיקון עצמי או שינוי דובר; לא מוצעת החלפה.</p>}
    {!!g.mismatches.length&&<div>צורות לבדיקה: {g.mismatches.map((h,k)=><span key={k}>{k?' · ':''}״{h.word}״</span>)}</div>}
    {g.candidates.map((h,k)=><div key={k}>חלופה לבדיקת האזנה בלבד: ״{h.word}״ ← ״{h.fix}״</div>)}
    <p className="hint">לא זוהתה המילה מחדש מהשמע. אין לשנות דיבור שנאמר כך בפועל.</p>
    <div className="row">
      {file&&audio&&<button className="btn btn-ghost btn-sm" onClick={()=>listen('gender'+index,audio.a,audio.b)}>{playing==='gender'+index?'⏹':'▶'} {audio.limited?'האזנה — חלק מתחילת הפסקה':'האזנה לפסקה'}</button>}
      <button className="btn btn-ghost btn-sm" onClick={()=>onJump(index)}>מעבר לפסקה בתמליל</button>
    </div>
  </div>;
}
