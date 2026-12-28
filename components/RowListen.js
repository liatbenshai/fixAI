'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {fmtTime} from '../lib/doc.js';

/* האזנה לדובר בשלב שיוך הדוברים בעבודה חדשה, לפני שמתחילים לעבוד.
   win = {t,e} מ-sampleWindows (קטע של עד 10 שניות). לחיצה שוב עוצרת. */
export function useRowListen(audioFile){
  const url=useMemo(()=>audioFile?URL.createObjectURL(audioFile):'',[audioFile]);
  const au=useRef(null),[now,setNow]=useState('');
  useEffect(()=>()=>{if(au.current){au.current.ontimeupdate=null;au.current.pause();au.current=null;}setNow('');if(url)URL.revokeObjectURL(url);},[url]);
  function play(id,w){
    if(!url||!w)return;
    if(!au.current)au.current=new Audio(url);
    const a=au.current;
    if(now===id){a.pause();setNow('');return;}
    const go=()=>{a.currentTime=w.t;a.ontimeupdate=()=>{if(a.currentTime>=w.e){a.pause();setNow('');}};a.onended=()=>setNow('');
      a.play().then(()=>setNow(id)).catch(()=>setNow(''));};
    if(a.readyState>=1)go();else{a.onloadedmetadata=()=>{a.onloadedmetadata=null;go();};a.load();}
  }
  return {now,play,can:!!url};
}

export function RowListenBtn({id,win,L}){
  if(!L.can)return <small className="cnt" style={{display:'block'}}>פתחי הקלטה (שלב 2) כדי להאזין</small>;
  if(!win)return <small className="cnt" style={{display:'block'}}>אין זמן בפלט, אין קטע להשמעה</small>;
  return <button type="button" className="btn btn-sm" style={{marginTop:4}} onClick={()=>L.play(id,win)}
    title={`משמיע עד 10 שניות מ-${fmtTime(win.t,true)}. לחיצה שוב עוצרת`}>{L.now===id?'■ עצירה':'▶ האזנה'}</button>;
}
