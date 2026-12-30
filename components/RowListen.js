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

// כפתור פתיחת הקלטה להאזנה, כשההקלטה עוד לא נטענה. במקום להעלים את השמיעה, מאפשרים לטעון אותה כאן
export function PickAudioBtn({onPickAudio}){
  if(!onPickAudio)return <small className="cnt" style={{color:'#b3261e'}}>כדי לשמוע: חזרה ופתיחת הקלטה בשלב 2.</small>;
  return <label className="btn btn-sm btn-primary" style={{cursor:'pointer'}} title="טוענת את ההקלטה רק להאזנה, בלי לצאת מהחלון">🎧 פתיחת הקלטה לשמיעה
    <input type="file" accept="audio/*,video/*" hidden onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)onPickAudio(f);}}/></label>;
}

// כפתור שמיעה אחד. win = {t,e}. תמיד מציג משהו: שמיעה, טעינת הקלטה, או הסבר למה אין קטע
export function ListenBtn({id,win,L,onPickAudio,label}){
  if(!L.can)return <PickAudioBtn onPickAudio={onPickAudio}/>;
  if(!win)return <small className="cnt">{label?label+': ':''}אין זמן בפלט, אין קטע להשמעה</small>;
  return <button type="button" className="btn btn-sm" onClick={()=>L.play(id,win)}
    title={`משמיע עד 10 שניות מ-${fmtTime(win.t,true)}. לחיצה שוב עוצרת`}>{L.now===id?'■ עצירה':'▶ '+(label||'שמיעת 10 שניות')}</button>;
}

// כל יעדי השמיעה של בעיה אחת (issue.listen מ-recSummary). בלי הקלטה מוצג כפתור טעינה אחד
export function ListenTargets({targets,L,onPickAudio}){
  if(!targets||!targets.length)return null;
  if(!L.can)return <span className="rs-listen"><PickAudioBtn onPickAudio={onPickAudio}/></span>;
  const many=targets.length>1;
  return <span className="rs-listen" style={{display:'inline-flex',flexWrap:'wrap',gap:6,alignItems:'center'}}>
    {targets.map(t=><span key={t.id} style={{display:'inline-flex',gap:4,alignItems:'center'}}>
      <ListenBtn id={t.id} win={t.win} L={L} onPickAudio={onPickAudio} label={many?t.label:''}/>
      {!many&&t.win&&<small className="cnt">"{t.text}" · ב-{fmtTime(t.win.t,true)}</small>}</span>)}</span>;
}

export function RowListenBtn({id,win,L,onPickAudio}){
  return <div style={{marginTop:4}}><ListenBtn id={id} win={win} L={L} onPickAudio={onPickAudio}/></div>;
}
