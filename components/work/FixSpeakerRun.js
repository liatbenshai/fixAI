'use client';
// F10: מתקנים לאחור דובר שנקבע בטעות ("חשבתי ששלומי, ואז הבנתי שזה משה").
// רואים את הפסקאות האחרונות עד הסמן, מסמנים אילו להעביר, ובוחרים את הדובר הנכון (גם באות שלו). בטל ב-Esc או בלחצן הביטול למעלה.
import {useState,useMemo} from 'react';

export default function FixSpeakerRun({lines,speakers,start,onApply,onClose}){
  // lines: [{i,speaker,text}] עד הסמן (הכי חדשה אחרונה). start = אינדקס הפסקה של הסמן בתוכן הרשימה
  const last=lines.length-1;
  const init=useMemo(()=>{
    const cur=lines[last]&&lines[last].speaker,s=new Set();
    for(let k=last;k>=0&&lines[k].speaker===cur;k--)s.add(k);return s;
  // eslint-disable-next-line
  },[]);
  const [sel,setSel]=useState(init);
  const [name,setName]=useState('');const [ver,setVer]=useState(false);
  const cur=lines[last]&&lines[last].speaker;
  const toggle=k=>setSel(x=>{const y=new Set(x);y.has(k)?y.delete(k):y.add(k);return y;});
  const allOf=n=>setSel(new Set(lines.map((l,k)=>l.speaker===n?k:-1).filter(k=>k>=0)));
  const go=n=>{const ks=[...sel].sort((a,b)=>a-b);if(!ks.length||!n)return;onApply(ks.map(k=>lines[k].i),n,ver);};
  const key=e=>{
    if(e.key==='Escape'){e.preventDefault();onClose();return;}
    if(e.target.tagName==='INPUT'){if(e.key==='Enter'&&name.trim()){e.preventDefault();go(name.trim());}return;}
    if(e.key.length===1&&!e.ctrlKey&&!e.altKey&&!e.metaKey){const sp=speakers.find(s=>s.code===e.key);if(sp){e.preventDefault();go(sp.name);}}
  };
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" tabIndex={-1} ref={r=>r&&!r.contains(document.activeElement)&&r.focus()} onKeyDown={key}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>תיקון דובר לאחור</h3>
        <p className="hint" style={{margin:'0 0 6px'}}>מסמנים את הפסקאות שהדובר שלהן שגוי (כבר מסומנות הפסקאות האחרונות של {cur||'הדובר'} עד הסמן), ואז לוחצים על הדובר הנכון או מקלידים את האות שלו.</p>
        <div className="fsr-list">{lines.map((l,k)=>(
          <label key={k} className={'fsr-row'+(sel.has(k)?' on':'')}>
            <input type="checkbox" checked={sel.has(k)} onChange={()=>toggle(k)}/>
            <b>{l.speaker}</b><span>{l.text}</span></label>))}</div>
        <div className="row" style={{marginTop:6}}>
          {[...new Set(lines.map(l=>l.speaker))].map(n=><button key={n} className="btn btn-ghost btn-sm" onClick={()=>allOf(n)} title="מסמן את כל הפסקאות של הדובר הזה ברשימה">כל של {n}</button>)}
          <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set())}>ניקוי סימון</button>
        </div>
        <label className="hint" style={{display:'block',margin:'8px 0 0'}}><input type="checkbox" checked={ver} onChange={e=>setVer(e.target.checked)}/> ✔ אני בטוחה בדובר (מזהה את הקול): לסמן כמאומת, והמערכת לא תשנה</label>
        <div className="row" style={{marginTop:8}}><b>הדובר הנכון ({sel.size} פסקאות):</b></div>
        <div className="row">{speakers.map(s=>(
          <button key={s.name} className="btn btn-primary btn-sm" disabled={!sel.size} style={{background:s.color||undefined}} onClick={()=>go(s.name)}>{s.code?s.code+' · ':''}{s.name}</button>))}</div>
        <div className="row"><input type="text" value={name} list="fsrNames" placeholder="או שם חדש (Enter)" onChange={e=>setName(e.target.value)} style={{flex:1}}/>
          <button className="btn btn-ghost btn-sm" disabled={!sel.size||!name.trim()} onClick={()=>go(name.trim())}>העברה</button></div>
        <datalist id="fsrNames">{speakers.map(s=><option key={s.name} value={s.name}/>)}</datalist>
      </div>
    </div>
  );
}
