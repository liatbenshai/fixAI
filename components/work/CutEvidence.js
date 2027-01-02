'use client';
import {clock} from '../../lib/range.js';
export default function CutEvidence({cut,file,playing,listen,selected,onSelect}){
  if(!cut)return null;
  return <div style={{border:'1px solid var(--border,#ddd)',padding:8,margin:'6px 0'}}>
    <b>{cut.kind==='whole'?'הצעה: מילה שלמה, להסיר את המקף':'הצעה להשלמת מילה קטועה'} — לא אימות</b>
    <p><s>{cut.from}</s> ← <b>{cut.to}</b></p>
    <p className="hint">המילה המלאה מופיעה בתחילת המשך דבריו של {cut.verified?'אותו דובר מאומת':'אותו דובר לפי השמות הנוכחיים בתמליל (לא מאומתים)'}.
      {' '}זה רמז מהתוכן, לא הוכחה שהמילה המלאה נאמרה.</p>
    <p>{clock(cut.sourceTime)} · ״{cut.sourceText}״</p>
    {file&&<div className="row">
      <button type="button" className="btn btn-ghost btn-sm" onClick={()=>listen('cut'+cut.i,cut.clip.a,cut.clip.b)}>{playing==='cut'+cut.i?'⏹':'▶'} האזנה לסוף הפסקה (משוער)</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={()=>listen('cut-resume'+cut.i,cut.sourceTime)}>{playing==='cut-resume'+cut.i?'⏹':'▶'} האזנה להמשך</button>
    </div>}
    <label><input type="checkbox" checked={selected} onChange={e=>onSelect(e.target.checked)}/> אני מאשרת שהמילה ברורה ושיש לכתוב אותה במלואה</label>
  </div>;
}
