'use client';
// F9 בתוך התמליל: נותנים שם לדובר של הפסקה שבה הסמן עומד, בלי לצאת מההקלדה.
// Enter = בכל התמליל (כל הפסקאות של הדובר הזה), Shift+Enter = רק בפסקה הזו
import {useState} from 'react';

export default function NameSpeaker({cur,add,speakers,roster,onAll,onThis,onAdd,onClose}){
  const [v,setV]=useState('');const [g,setG]=useState('');
  const go=all=>{const n=v.trim();if(!n)return;if(add)onAdd(n,g);else if(all&&cur)onAll(n,g);else onThis(n,g);};
  const names=[...new Set([...roster.map(c=>(c.name||'').trim()),...speakers.map(s=>s.name)].filter(n=>n&&n!==cur))];
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal small">
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>{add?'דובר חדש':cur?<>מי זה "{cur}"?</>:'מי מדבר בפסקה הזו?'}</h3>
        <input type="text" autoFocus value={v} list="nsNames" placeholder="שם, למשל יוסי כהן" style={{width:'100%'}}
          onChange={e=>setV(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();go(!e.shiftKey);}if(e.key==='Escape'){e.preventDefault();onClose();}}}/>
        <div className="row" style={{marginTop:6}}>
          <select value={g} onChange={e=>setG(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();go(!e.shiftKey);}}}><option value="">זכר/נקבה (לא חובה)</option><option value="m">גבר</option><option value="f">אישה</option></select></div>
        <datalist id="nsNames">{names.map(n=><option key={n} value={n}/>)}</datalist>
        {add?<div className="row"><button className="btn btn-primary btn-sm" disabled={!v.trim()} onClick={()=>go(true)}>הוספה (Enter)</button></div>:
        <div className="row">
          {cur&&<button className="btn btn-primary btn-sm" disabled={!v.trim()} onClick={()=>go(true)}>בכל התמליל (Enter)</button>}
          <button className={'btn btn-sm '+(cur?'btn-ghost':'btn-primary')} disabled={!v.trim()} onClick={()=>go(false)}>רק בפסקה הזו{cur?' (Shift+Enter)':' (Enter)'}</button>
          <button className="btn btn-ghost btn-sm" disabled={!v.trim()} onClick={()=>onAdd(v.trim(),g)}>רק להוסיף לרשימה</button>
        </div>}
        <p className="hint" style={{margin:'6px 0 0'}}>{add?'הדובר נוסף לרשימה עם אות משלו. אחר כך מקלידים את האות ואז Tab בפסקה שלו, או F9.':cur?`"בכל התמליל" נותן את השם לכל הפסקאות של "${cur}". שם של דובר שכבר קיים מאחד אותם (אפשר לבטל).`:'הדובר נוסף לרשימה אם הוא עוד לא בה.'}</p>
      </div>
    </div>
  );
}
