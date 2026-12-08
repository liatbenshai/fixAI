'use client';
/* כשהאתר עודכן (למשל אחרי תיקון), חלון שנשאר פתוח עדיין מריץ את הגרסה הישנה.
   כאן בודקים את זה כשחוזרים לחלון, ומציעים לרענן */
import {useEffect,useState} from 'react';
export default function UpdateBanner(){
  const [newer,setNewer]=useState(false);
  useEffect(()=>{
    const mine=process.env.NEXT_PUBLIC_BUILD;let last=0;
    const check=async()=>{
      if(document.visibilityState!=='visible'||Date.now()-last<60000)return;last=Date.now();
      try{const v=(await (await fetch('/version',{cache:'no-store'})).text()).trim();if(v&&mine&&v!==mine)setNewer(true);}catch(e){}
    };
    check();const iv=setInterval(check,5*60000);
    document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
    return()=>{clearInterval(iv);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);};
  },[]);
  if(!newer)return null;
  return <div className="update-banner">יש גרסה חדשה של המערכת. <button className="btn btn-primary btn-sm" onClick={()=>{window.dispatchEvent(new Event('timlul-save'));setTimeout(()=>location.reload(),800);}}>שמירה ורענון</button></div>;
}
