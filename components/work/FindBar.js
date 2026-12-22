'use client';
// חיפוש והחלפה במסך העבודה (Ctrl+H), כמו בוורד.
// ed: ה-ref של העורך. dirty: לסמן שיש מה לשמור. recount: לספור מחדש סימונים אחרי ביטול.
import {useEffect,useRef,useState} from 'react';
import {matches} from '../../lib/shortcuts.js';
import {findAll,replaceRange,paint,clearPaint} from '../../lib/findreplace.js';

export function useFindReplace({ed,dirty,recount,settings}){
  const setRef=useRef(settings);setRef.current=settings;
  const [fr,setFr]=useState(null); // {q,r,whole,mcase}
  const [frInfo,setFrInfo]=useState({n:0,cur:-1,msg:''});
  const frRanges=useRef([]),frCur=useRef(-1),frFrom=useRef(null),frUndo=useRef(null),frQRef=useRef(null);
  const [frCanUndo,setFrCanUndo]=useState(0);
  function openFind(){
    const sel=getSelection();let q='';
    if(sel.rangeCount&&ed.current.contains(sel.anchorNode)){const r=sel.getRangeAt(0);frFrom.current=r.cloneRange();if(!r.collapsed)q=r.toString().trim().slice(0,80);}
    setFr(f=>({q:q||(f&&f.q)||'',r:(f&&f.r)||'',whole:!!(f&&f.whole),mcase:!!(f&&f.mcase)}));
    frCur.current=-1;
    setTimeout(()=>{if(frQRef.current){frQRef.current.focus();frQRef.current.select();}},0);
  }
  function closeFind(){
    const r=frRanges.current[frCur.current];
    clearPaint();setFr(null);frRanges.current=[];
    ed.current.focus({preventScroll:true});
    if(r){try{const c=r.cloneRange();c.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(c);}catch(e){}}
  }
  function refind(keep){
    if(!fr||!fr.q){frRanges.current=[];paint([]);setFrInfo(i=>({...i,n:0,cur:-1}));return [];}
    const rs=findAll(ed.current,fr.q,{whole:fr.whole,matchCase:fr.mcase});
    frRanges.current=rs;
    let cur=keep!=null?Math.min(keep,rs.length-1):-1;
    frCur.current=cur;paint(rs,cur);setFrInfo(i=>({...i,n:rs.length,cur}));
    return rs;
  }
  useEffect(()=>{if(fr)refind();// eslint-disable-next-line
  },[fr&&fr.q,fr&&fr.whole,fr&&fr.mcase]);
  function showMatch(i){
    const rs=frRanges.current;if(!rs.length)return;
    frCur.current=i;paint(rs,i);setFrInfo(x=>({...x,cur:i,msg:''}));
    const el=rs[i].startContainer.parentElement;const p=el&&el.closest('p');
    if(p)p.scrollIntoView({block:'center'});
  }
  function frNext(dir){
    let rs=frRanges.current;if(!rs.length)rs=refind();if(!rs.length){setFrInfo(x=>({...x,msg:'לא נמצא'}));return;}
    let i=frCur.current;
    if(i<0){
      // מהמקום שבו עמד הסמן
      const f=frFrom.current;i=dir>0?0:rs.length-1;
      if(f){const k=rs.findIndex(r=>r.compareBoundaryPoints(Range.START_TO_START,f)>=0);i=dir>0?(k<0?0:k):((k<0?rs.length:k)-1+rs.length)%rs.length;}
    }else i=(i+dir+rs.length)%rs.length;
    showMatch(i);
  }
  function frReplace(){
    const rs=frRanges.current;const i=frCur.current;
    if(i<0||!rs[i]){frNext(1);return;}
    replaceRange(rs[i],fr.r);dirty();
    const left=refind(i);
    if(left.length)showMatch(Math.min(i,left.length-1));else setFrInfo(x=>({...x,msg:'אין עוד'}));
  }
  function frReplaceAll(){
    const rs=refind();if(!rs.length){setFrInfo(x=>({...x,msg:'לא נמצא'}));return;}
    frUndo.current=ed.current.innerHTML;
    for(let k=rs.length-1;k>=0;k--)replaceRange(rs[k],fr.r);
    dirty();refind();setFrCanUndo(rs.length);setFrInfo(x=>({...x,msg:`הוחלפו ${rs.length} מקומות`}));
  }
  function frUndoAll(){
    if(frUndo.current==null)return;ed.current.innerHTML=frUndo.current;frUndo.current=null;setFrCanUndo(0);
    recount();dirty();refind();setFrInfo(x=>({...x,msg:'ההחלפה בוטלה'}));
  }
  useEffect(()=>{
    const onKey=e=>{if(matches(setRef.current,'find',e)){e.preventDefault();openFind();}};
    window.addEventListener('keydown',onKey,true);return()=>{window.removeEventListener('keydown',onKey,true);clearPaint();};
  // eslint-disable-next-line
  },[]);
  // אחרי הקלדה בתמליל: הספירה מתעדכנת כשהחלון פתוח
  function onEditorInput(){if(fr){clearTimeout(window.__frT);window.__frT=setTimeout(()=>refind(),400);}}
  const bar=(fr&&<div className="findbar" role="search" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();closeFind();}}}>
            <div className="fb-row">
              <input ref={frQRef} placeholder="חיפוש" value={fr.q} onChange={e=>{frCur.current=-1;setFr({...fr,q:e.target.value});}}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();frNext(e.shiftKey?-1:1);}}}/>
              <span className="fb-count">{fr.q?(frInfo.n?(frInfo.cur>=0?`${frInfo.cur+1} מתוך ${frInfo.n}`:`${frInfo.n} נמצאו`):'0'):''}</span>
              <button className="btn btn-ghost btn-sm" onClick={()=>frNext(-1)} title="הקודם (Shift+Enter)">‹</button>
              <button className="btn btn-ghost btn-sm" onClick={()=>frNext(1)} title="הבא (Enter)">›</button>
              <button className="fb-x" onClick={closeFind} title="סגירה (Esc)">✕</button>
            </div>
            <div className="fb-row">
              <input placeholder="החלפה ב-" value={fr.r} onChange={e=>setFr({...fr,r:e.target.value})}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(e.ctrlKey)frReplaceAll();else frReplace();}}}/>
              <button className="btn btn-primary btn-sm" onClick={frReplace} title="Enter">החלפה</button>
              <button className="btn btn-primary btn-sm" onClick={frReplaceAll} title="Ctrl+Enter">החלפת הכל</button>
            </div>
            <div className="fb-row fb-opts">
              <label><input type="checkbox" checked={fr.whole} onChange={e=>{frCur.current=-1;setFr({...fr,whole:e.target.checked});}}/> מילה שלמה</label>
              <label><input type="checkbox" checked={fr.mcase} onChange={e=>{frCur.current=-1;setFr({...fr,mcase:e.target.checked});}}/> אותיות גדולות/קטנות (אנגלית)</label>
              {frInfo.msg&&<span className="fb-msg">{frInfo.msg}</span>}
              {frCanUndo>0&&<button className="lnk" onClick={frUndoAll}>ביטול ההחלפה</button>}
            </div>
          </div>);
  return {open:!!fr,openFind,closeFind,onEditorInput,bar};
}
