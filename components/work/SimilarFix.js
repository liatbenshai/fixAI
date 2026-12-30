'use client';
// אחרי תיקון דובר: הצעה להעביר גם את הפסקאות הסמוכות של אותו דובר קודם. הכול מסומן מראש, ומורידים סימון למה שלא.
import {useState} from 'react';

export default function SimilarFix({name,lines,onApply,onClose}){
  const [sel,setSel]=useState(()=>new Set(lines.map((_,k)=>k)));
  const toggle=k=>setSel(x=>{const y=new Set(x);y.has(k)?y.delete(k):y.add(k);return y;});
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" tabIndex={-1} ref={r=>r&&!r.contains(document.activeElement)&&r.focus()} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();onClose();}else if(e.key==='Enter'&&e.target.tagName!=='INPUT'){e.preventDefault();onApply([...sel]);}}}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>גם אלה של {name}?</h3>
        <p className="hint" style={{margin:'0 0 6px'}}>בגלל התיקון, אלה פסקאות סמוכות שעדיין מסומנות כדובר הקודם, ברצף אחד איתו. מסומן מה שיעבור. אפשר להוריד סימון.</p>
        <div className="fsr-list">{lines.map((l,k)=>(
          <label key={k} className={'fsr-row'+(sel.has(k)?' on':'')}>
            <input type="checkbox" checked={sel.has(k)} onChange={()=>toggle(k)}/>
            <b>{l.speaker}</b><span>{l.text}</span></label>))}</div>
        <div className="row" style={{marginTop:8}}>
          <button className="btn btn-primary btn-sm" disabled={!sel.size} onClick={()=>onApply([...sel].sort((a,b)=>a-b))}>העברה של {sel.size} ל{name} (Enter)</button>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>לא, תודה (Esc)</button>
        </div>
      </div>
    </div>
  );
}
