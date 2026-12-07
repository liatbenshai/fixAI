'use client';
/* כפתור "התקנה במחשב": מופיע ב-Chrome וב-Edge כשאפשר להתקין, ונעלם באפליקציה המותקנת */
import {useEffect,useState} from 'react';
export default function InstallButton(){
  const [ev,setEv]=useState(null);
  const [inApp,setInApp]=useState(true);
  useEffect(()=>{
    setInApp(matchMedia('(display-mode: standalone)').matches);
    const h=e=>{e.preventDefault();setEv(e);};
    const done=()=>setEv(null);
    addEventListener('beforeinstallprompt',h);addEventListener('appinstalled',done);
    return()=>{removeEventListener('beforeinstallprompt',h);removeEventListener('appinstalled',done);};
  },[]);
  if(inApp||!ev)return null;
  return <button className="btn btn-ghost install-btn" title="מתקין את המערכת כאפליקציה במחשב הזה, עם אייקון בשולחן העבודה"
    onClick={async()=>{ev.prompt();await ev.userChoice.catch(()=>{});setEv(null);}}>⬇ התקנה במחשב</button>;
}
