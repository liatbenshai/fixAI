import {useEffect,useRef} from 'react';

// מונה זמן עבודה שקט: סופר שניות רק כשהחלון פעיל ובפועל עובדים (הקלדה, עכבר או הקלטה מתנגנת).
// אחרי IDLE_SEC בלי פעילות הספירה נעצרת. נשמר ב-meta.workSec, בענן וגם במחשב הזה.
const IDLE_SEC=60,FLUSH_MS=30000;
export function useWorkTimer({work,au,onSave}){
  const workR=useRef(work);workR.current=work;
  const key='timlul-worksec-'+work.id;
  const sec=useRef(0),saved=useRef(0),last=useRef(Date.now());
  useEffect(()=>{
    let loc=0;try{loc=+localStorage.getItem(key)||0;}catch(e){}
    sec.current=Math.max(+(work.meta&&work.meta.workSec)||0,loc);saved.current=sec.current;last.current=Date.now();
    const poke=()=>{last.current=Date.now();};
    const evs=['keydown','pointerdown','pointermove','wheel'];
    evs.forEach(e=>window.addEventListener(e,poke,{passive:true}));
    const tick=setInterval(()=>{
      const x=au.current,playing=!!(x&&x.src&&!x.paused&&!x.ended);
      if(document.visibilityState!=='visible'||!document.hasFocus())return;
      if(playing)last.current=Date.now();
      if(Date.now()-last.current>IDLE_SEC*1000)return;
      sec.current+=1;
    },1000);
    const flush=cloud=>{
      if(sec.current===saved.current)return;
      try{localStorage.setItem(key,String(sec.current));}catch(e){}
      if(cloud){saved.current=sec.current;onSave({meta:{...(workR.current.meta||{}),workSec:sec.current}}).catch(()=>{saved.current=-1;});}
    };
    const fl=setInterval(()=>flush(true),FLUSH_MS);
    const local=setInterval(()=>flush(false),5000);
    const hide=()=>flush(true);
    window.addEventListener('pagehide',hide);
    return()=>{
      evs.forEach(e=>window.removeEventListener(e,poke));
      clearInterval(tick);clearInterval(fl);clearInterval(local);window.removeEventListener('pagehide',hide);
      flush(true);
    };
    // eslint-disable-next-line
  },[work.id]);
}
