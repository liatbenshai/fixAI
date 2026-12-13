'use client';
// הוספה להחלפה האוטומטית מתוך מסך העבודה (Ctrl+4 או F8): פופאפ קטן שנשמר ונעלם.
// ed: ה-ref של העורך. ac: רשימת ההחלפות (useAutocorrect). setMsg: הודעה במסך העבודה.
import {useRef,useState} from 'react';
import {upsertAutocorrect,wordAtCaret} from '../../lib/autocorrect.js';
import {captureView,restoreView} from './dom.js';

export function useAcPopup({ed,ac,setMsg,pageRef}){
  const [acOpen,setAcOpen]=useState(false);
  const [acF,setAcF]=useState('');const [acT,setAcT]=useState('');const [acMsg,setAcMsg]=useState('');
  const acRange=useRef(null),acToRef=useRef(null),acView=useRef(null);
  // Ctrl+4 או F8: הקיצור נלקח מהמילה שלפני הסמן או מהטקסט המסומן, והסמן עובר לשדה "מוחלף ב-"
  function startAcAdd(){
    const sel=getSelection();
    acRange.current=sel.rangeCount?sel.getRangeAt(0).cloneRange():null;
    acView.current=captureView(ed.current,pageRef&&pageRef.current);
    setAcF(wordAtCaret());setAcT('');setAcMsg('');setAcOpen(true);
    setTimeout(()=>acToRef.current&&acToRef.current.focus(),0);
  }
  function backToText(){
    setAcOpen(false);
    // בלי קפיצה לתחילת התמליל: הגלילה והסמן חוזרים בדיוק למקום שהיו בו
    restoreView(ed.current,pageRef&&pageRef.current,acView.current);
  }
  async function addAc(){
    const f=acF.trim(),t=acT.trim();if(!f||!t)return;
    try{
      await upsertAutocorrect([{src:f,dst:t}]);
      setAcF('');setAcT('');backToText();setMsg(`נוסף להחלפה האוטומטית: ${f} ← ${t}`);
    }catch(e){setAcMsg(e.message);}
  }
  const el=(acOpen&&<div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)backToText();}}>
          <div className="ws-modal small"><h3>הוספה להחלפה האוטומטית</h3>
            <input className="search" style={{width:'100%',marginBottom:6}} placeholder="מקלידים, למשל ע'ד" value={acF} onChange={e=>setAcF(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();acToRef.current.focus();}if(e.key==='Escape')backToText();}}/>
            <input ref={acToRef} className="search" style={{width:'100%'}} placeholder="מוחלף ב-, למשל עורך דין" value={acT} onChange={e=>setAcT(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addAc();}if(e.key==='Escape')backToText();}}/>
            <div className="row" style={{marginTop:6}}><button className="btn btn-primary btn-sm" onClick={addAc}>הוספה</button>
              {acF&&acT&&ac.map.has(acF.trim())&&<span className="ex">קיים: {ac.map.get(acF.trim())}. יעודכן.</span>}</div>
            {acMsg&&<p className="tip" style={{color:'var(--green)'}}>{acMsg}</p>}
            {ac.err&&<p className="err">{ac.err}</p>}
            <p className="tip">Enter שומר וחוזר לתמליל, Esc סוגר. את הרשימה המלאה עורכים בעמוד "החלפות אוטומטיות".</p>
                    </div></div>);
  return {start:startAcAdd,el};
}
