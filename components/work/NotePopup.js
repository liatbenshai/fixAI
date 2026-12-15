'use client';
// הערה חופשית מתוך התמליל (Alt+0 או F9): כותבים כל הערה, והיא נכנסת בסוגריים במקום הסמן.
//  • שורה נפרדת בלי דובר (tagline, גם בייצוא), או בתוך השורה, למשל "(לוחש)" באמצע משפט
//  • מה שנכתב נשמר ב-settings.customNotes ומוצע בפעם הבאה
import {useRef,useState} from 'react';
import {captureView,restoreView,paraOf,spOf} from './dom.js';
import {insertTag} from '../../lib/typing.js';

export const noteClean=t=>(t||'').replace(/[‎‏]/g,'').trim().replace(/^\(+|\)+$/g,'').trim();
// רשימה שמתעדכנת: האחרונה בראש, בלי כפילויות, עד 100
export const rememberNote=(list,t)=>[t,...(list||[]).filter(x=>x!==t)].slice(0,100);

// הסמן באמצע הטקסט של הפסקה (לא בתחילה ולא בסוף): שם הערה בתוך השורה עדיפה
function inMiddle(p,r){
  const b=spOf(p),skip=b?b.textContent.length:0;
  const m=document.createRange();m.setStart(p,0);
  try{m.setEnd(r.startContainer,r.startOffset);}catch(e){return false;}
  const a=m.toString().length,len=p.textContent.length;
  return a>skip&&a<len;
}

export function useNotePopup({ed,settings,setSettings,setMsg,dirty,recount,pageRef}){
  const [open,setOpen]=useState(false);
  const [txt,setTxt]=useState('');const [inline,setInline]=useState(false);
  const inRef=useRef(null),range=useRef(null),view=useRef(null);
  const list=settings.customNotes||[];
  function start(){
    const root=ed.current;if(!root)return;
    const sel=getSelection();
    range.current=sel.rangeCount&&root.contains(sel.anchorNode)?sel.getRangeAt(0).cloneRange():null;
    view.current=captureView(root,pageRef&&pageRef.current);
    const p=range.current?paraOf(range.current.startContainer,root):null;
    setInline(!!(p&&inMiddle(p,range.current)));
    setTxt('');setOpen(true);
    setTimeout(()=>inRef.current&&inRef.current.focus(),0);
  }
  function close(){
    setOpen(false);
    restoreView(ed.current,pageRef&&pageRef.current,view.current);
  }
  function put(text,inl){
    const root=ed.current;
    restoreView(root,pageRef&&pageRef.current,view.current);
    root.focus({preventScroll:true});
    const sel=getSelection();
    if(range.current&&root.contains(range.current.startContainer)){sel.removeAllRanges();sel.addRange(range.current);}
    if(!sel.rangeCount||!root.contains(sel.anchorNode)){setMsg('קודם מקמי את הסמן בתמליל.');return false;}
    if(inl){insertTag(text,false);return true;}
    const r=sel.getRangeAt(0),p=paraOf(r.startContainer,root);
    if(!p){insertTag(text,false);return true;}
    const b=spOf(p),rest=p.textContent.slice(b?b.textContent.length:0).replace(/[\s ‎‏]/g,'');
    if(!rest){insertTag(text,true);return true;}
    // שורה חדשה אחרי הפסקה (או לפניה, אם הסמן בתחילתה)
    const m=document.createRange();m.setStart(p,0);m.setEnd(r.startContainer,r.startOffset);
    const atStart=m.toString().length<=(b?b.textContent.length:0);
    const np=document.createElement('p');np.className='tagline';np.textContent='('+text+')';
    if(atStart)p.before(np);else p.after(np);
    const cr=document.createRange();cr.setStart(np.firstChild,np.firstChild.length);cr.collapse(true);sel.removeAllRanges();sel.addRange(cr);
    np.scrollIntoView({block:'nearest'});
    return true;
  }
  function submit(){
    const text=noteClean(txt);if(!text)return;
    setOpen(false);
    if(put(text,inline)){
      setSettings({customNotes:rememberNote(list,text)});
      recount();dirty();
    }
  }
  const q=noteClean(txt);
  const shown=list.filter(x=>!q||x.includes(q)).slice(0,12);
  const el=(open&&<div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="ws-modal small"><h3>הערה בתוך התמליל</h3>
      <input ref={inRef} type="text" dir="rtl" style={{width:'100%'}} value={txt} placeholder="למשל: מדברים יחד - לא ניתן לפענח מה נאמר"
        onChange={e=>setTxt(e.target.value)}
        onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();submit();}else if(e.key==='Escape'){e.preventDefault();close();}}}/>
      <label style={{display:'block',margin:'6px 0'}}><input type="checkbox" checked={inline} onChange={e=>setInline(e.target.checked)}/> בתוך השורה (במקום שורה נפרדת בלי דובר)</label>
      {shown.length>0&&<div className="tags">
        {shown.map(x=><button key={x} className="tag" onClick={()=>setTxt(x)} onDoubleClick={()=>{setTxt(x);}} title="לחיצה ממלאת, אפשר לערוך לפני ההוספה">{x}
          <span role="button" title="להסיר מההצעות" style={{marginInlineStart:6,opacity:.6}} onClick={e=>{e.stopPropagation();setSettings({customNotes:list.filter(y=>y!==x)});}}>×</span></button>)}
      </div>}
      <p className="tip">הסוגריים נוספים לבד. הערות שכתבת נשמרות כהצעות להמשך.</p>
      <div className="row"><button className="btn btn-run btn-sm" disabled={!q} onClick={submit}>הוספה (Enter)</button>
        <button className="btn btn-ghost btn-sm" onClick={close}>ביטול (Esc)</button></div>
    </div></div>);
  return {start,el};
}
