'use client';
// חלון "זיהוי לפי קול": הסבר, התקדמות, ורשימת הצעות שמאשרים אחת אחת. שום דבר לא משתנה בלי אישור.
import {useState} from 'react';
import {clock} from '../../lib/range.js';

export default function VoiceIdRun({vid,onRun,onApply,onClose}){
  const [sel,setSel]=useState(new Set());
  const toggle=k=>setSel(x=>{const y=new Set(x);y.has(k)?y.delete(k):y.add(k);return y;});
  const names=Object.keys(vid.ver||{});
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" tabIndex={-1} onKeyDown={e=>{if(e.key==='Escape')onClose();}}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>זיהוי דוברים לפי קול</h3>
        {vid.phase==='ask'&&<>
          <p className="hint">המערכת לוקחת את הפסקאות המאומתות ✔ של כל דובר כדוגמה לקול שלו, ובודקת בשאר ההקלטה אם הקול בפסקה דומה יותר לדובר אחר. רק הצעות: את מאשרת כל אחת. פסקאות קצרות מאוד (פחות מכ-3 שניות) לא נבדקות, כי שם הקול לא מספיק לזיהוי.</p>
          <p>פסקאות מאומתות לפי דובר: {names.length?names.map(n=><b key={n} style={{marginInlineEnd:10}}>{n} ({vid.ver[n]})</b>):'אין עדיין.'}</p>
          {names.length<2&&<p className="hint">צריך פסקאות מאומתות ✔ של שני דוברים לפחות, באורך שלוש שניות לפחות (סימון: ⋯ של הדובר, "אימות").</p>}
          {vid.big&&<p className="hint">ההקלטה גדולה (מעל 45MB). הדפדפן עלול לא להצליח לפענח אותה בשלמותה. אפשר לנסות, ואם זה נכשל, צריך להגביל את העבודה לטווח זמן.</p>}
          <div className="row"><button className="btn btn-primary" disabled={names.length<2} onClick={onRun}>לבדוק {vid.count} פסקאות</button></div>
        </>}
        {vid.phase==='run'&&<p className="hint">{vid.msg}… {Math.round((vid.p||0)*100)}%</p>}
        {vid.phase==='err'&&<p style={{color:'var(--danger,#b00020)'}}>{vid.msg}</p>}
        {vid.phase==='res'&&<>
          {!vid.ok?<p>{vid.why}</p>:<>
            <p className="hint">{vid.same} פסקאות מתאימות לקול של הדובר המסומן ✓. {vid.unsure} לא ברורות או קצרות ונשארו כמו שהן. {vid.skipped>0&&`${vid.skipped} קצרות מדי ולא נבדקו. `}{vid.diff.length?`${vid.diff.length} הצעות לבדיקה:`:'אין הצעות שינוי.'}</p>
            <div className="fsr-list">{vid.diff.map((d,k)=>(
              <label key={k} className={'fsr-row'+(sel.has(k)?' on':'')}>
                <input type="checkbox" checked={sel.has(k)} onChange={()=>toggle(k)}/>
                <b>{clock(d.t)}</b><span><s>{d.speaker}</s> ← <b>{d.best}</b> · {d.text}</span></label>))}</div>
            {vid.diff.length>0&&<div className="row" style={{marginTop:6}}>
              <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set(vid.diff.map((_,k)=>k)))}>סימון הכול</button>
              <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set())}>ניקוי</button>
              <button className="btn btn-primary btn-sm" disabled={!sel.size} onClick={()=>onApply([...sel].sort((a,b)=>a-b))}>להעביר {sel.size} פסקאות</button></div>}
          </>}
        </>}
      </div>
    </div>
  );
}
