'use client';
import {recSummary} from '../lib/recSummary.js';
import {fmtTime} from '../lib/doc.js';

/* סיכום ההקלטה לפני שמתחילים: חלון קצר עם אורך, דוברים, מי נשמע ומי חסר, ומה חשוד */
export default function RecSummary({raw,rows,names,prevNames,duration,busy,onGo,onBack}){
  const s=recSummary({raw,rows,names,prevNames,duration});
  const L=(t)=>t.length?t.map(x=>x.name).join(', '):'אין';
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onBack();}}>
      <div className="ws-modal" dir="rtl">
        <h3>סיכום לפני שמתחילים</h3>
        <table><tbody>
          <tr><th>אורך ההקלטה</th><td>{duration?fmtTime(duration,true):'לא ידוע'}{s.textLen!=null&&<small className="cnt"> · התמלול מגיע עד {fmtTime(s.textLen,true)}</small>}</td></tr>
          <tr><th>דוברים שזוהו</th><td>{raw.trim()?`${s.speakers} (${s.paragraphs} שורות)`:'תמלול מההתחלה, אין פלט'}</td></tr>
          {names.length>0&&<>
            <tr><th>מהרשימה, נשמעו</th><td>{L(s.heard)}</td></tr>
            {raw.trim()&&<tr><th>נזכרו בטקסט בלבד</th><td>{L(s.mentioned)}</td></tr>}
            {raw.trim()&&<tr><th>חסרים</th><td style={s.missing.length?{color:'#b3261e'}:null}>{L(s.missing)}</td></tr>}</>}
          {raw.trim()&&s.unnamed.length>0&&<tr><th>בלי שם (אין ראיה)</th><td>{s.unnamed.map(r=>r.orig).join(', ')}</td></tr>}
        </tbody></table>
        {s.flags.length>0?<div style={{marginTop:8}}><b>מה חשוד</b><ul>{s.flags.map((x,i)=><li key={i}>{x}</li>)}</ul></div>
          :raw.trim()&&<p className="hint">לא נמצא דבר חשוד.</p>}
        <div className="row">
          <button className="btn btn-run" onClick={onGo} disabled={busy}>{busy?'מעבדת...':s.flags.length?'להמשיך בכל זאת':'להמשיך'}</button>
          <button className="btn btn-ghost" onClick={onBack}>חזרה לתיקון</button>
        </div>
      </div>
    </div>
  );
}
