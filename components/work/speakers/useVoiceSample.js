'use client';
// השמעת דגימת קול של דובר על נגן נפרד, כך שההקלטה הראשית נשארת בדיוק במקום שבו היא עמדה.
// אם ההקלטה הראשית מנגנת, היא נעצרת בזמן הדגימה וממשיכה מאותה נקודה אחריה.
import {useRef,useState,useEffect} from 'react';
import {okSample} from '../../../lib/voiceSample.js';

export function useVoiceSample({au,src,setMsg}){
  const el=useRef(null),stopAt=useRef(0),resume=useRef(false),[now,setNow]=useState('');
  function stop(){
    const x=el.current;if(x){x.onended=null;x.ontimeupdate=null;try{x.pause();}catch(e){}}
    const m=au.current;
    if(resume.current&&m&&m.paused)m.play().catch(()=>{});
    resume.current=false;setNow('');
  }
  function play(name,s){
    if(now===name){stop();return;}
    if(!okSample(s)){setMsg('אין עדיין דגימה לדובר הזה. אפשר לקבוע אחת ב-⋯ של הדובר.');return;}
    if(!src){setMsg('אין הקלטה פתוחה, ולכן אין מה להשמיע.');return;}
    if(now)stop();
    if(!el.current||el.current.__src!==src){
      if(el.current)try{el.current.pause();}catch(e){}
      el.current=new Audio(src);el.current.preload='auto';el.current.__src=src;
    }
    const x=el.current,m=au.current;
    resume.current=!!(m&&!m.paused);
    if(resume.current)m.pause();   // pause ישיר: בלי החזרה אחורה, כדי שהמקום ישאר בדיוק
    stopAt.current=s.e;
    const go=()=>{x.currentTime=s.t;x.playbackRate=1;x.ontimeupdate=()=>{if(x.currentTime>=stopAt.current)stop();};x.onended=stop;
      x.play().then(()=>setNow(name)).catch(()=>{setMsg('הדפדפן לא הצליח להשמיע את הדגימה.');stop();});};
    if(x.readyState>=1)go();else{x.onloadedmetadata=()=>{x.onloadedmetadata=null;go();};x.load();}
  }
  useEffect(()=>()=>{const x=el.current;if(x){x.onended=null;x.ontimeupdate=null;try{x.pause();}catch(e){}}},[]);
  useEffect(()=>{if(now)stop();/* eslint-disable-next-line */},[src]);
  return {playing:now,play,stop};
}
