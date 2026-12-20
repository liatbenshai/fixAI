'use client';
// תפריט קטן בקליק ימני על שם הדובר (או על מספר השורה) של פסקה בתמליל: דובר לא בטוח / מאומת / הסרת סימון.
import {useEffect} from 'react';

export default function ParaMenu({x,y,count,state,onPick,onClose}){
  useEffect(()=>{
    const k=e=>{if(e.key==='Escape')onClose();};
    window.addEventListener('keydown',k,true);return()=>window.removeEventListener('keydown',k,true);
  },[onClose]);
  const item=(kind,label,on)=><button key={kind} className={'pm-item'+(on?' on':'')} onMouseDown={e=>e.preventDefault()} onClick={()=>{onPick(kind);onClose();}}>{label}</button>;
  return (
    <div className="pm-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}} onContextMenu={e=>{e.preventDefault();onClose();}}>
      <div className="pm" style={{top:y,left:x}} role="menu">
        {count>1&&<div className="pm-h">{count} פסקאות</div>}
        {item('unsure','? דובר לא בטוח (F6)',state==='unsure')}
        {item('ver','✔ דובר מאומת (Shift+F6)',state==='ver')}
        {item('clear','בלי סימון (הדובר נשאר)',false)}
      </div>
    </div>
  );
}
