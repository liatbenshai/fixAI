'use client';
// כלי שמע נוספים לנגן: עוצמה, הגברת דיבור (מסנן + מדחס) ולולאה על קטע A-B.
// לא נוגע בפדל ובחזרה האוטומטית אחרי עצירה: רק מוסיף שרשרת שמע ומאזין לזמן.
import {useEffect,useRef,useState} from 'react';

export default function useAudioTools({au,src,volume,boost,setPlayer}){
  const [loop,setLoop]=useState({a:null,b:null,on:false});
  const chain=useRef(null);
  const loopRef=useRef(loop);loopRef.current=loop;

  // עוצמה: תכונת volume של האלמנט (0 עד 1)
  useEffect(()=>{const x=au.current;if(x)x.volume=Math.max(0,Math.min(1,volume));},[volume,src,au]);

  // הגברת דיבור: נבנית רק כשמדליקים, פעם אחת לכל אלמנט (createMediaElementSource אפשרי פעם אחת)
  useEffect(()=>{
    const x=au.current;if(!x||!src)return;
    if(!chain.current){
      if(!boost)return;
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
      try{
        const ctx=new AC(),s=ctx.createMediaElementSource(x);
        const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=120;
        const pk=ctx.createBiquadFilter();pk.type='peaking';pk.frequency.value=2800;pk.Q.value=0.8;pk.gain.value=0;
        const cp=ctx.createDynamicsCompressor();cp.threshold.value=-40;cp.knee.value=20;cp.ratio.value=6;cp.attack.value=0.01;cp.release.value=0.2;
        const gn=ctx.createGain();gn.gain.value=1;
        s.connect(hp);hp.connect(pk);pk.connect(cp);cp.connect(gn);gn.connect(ctx.destination);
        chain.current={ctx,pk,cp,gn};
      }catch{return;}
    }
    const c=chain.current;
    c.pk.gain.value=boost?5:0;c.cp.ratio.value=boost?6:1;c.cp.threshold.value=boost?-40:0;c.gn.gain.value=boost?2.2:1;
    if(boost&&c.ctx.state==='suspended')c.ctx.resume().catch(()=>{});
  },[boost,src,au]);

  // לולאה: בהגעה ל-B חוזרים ל-A
  useEffect(()=>{
    const x=au.current;if(!x)return;
    const on=()=>{const l=loopRef.current;if(l.on&&l.a!=null&&l.b!=null&&l.b>l.a&&x.currentTime>=l.b)x.currentTime=l.a;};
    x.addEventListener('timeupdate',on);return ()=>x.removeEventListener('timeupdate',on);
  },[src,au]);

  const now=()=>au.current?+au.current.currentTime.toFixed(1):0;
  return {
    loop,
    setA:()=>setLoop(l=>({...l,a:now(),on:l.b!=null&&l.b>now()?l.on:false})),
    setB:()=>setLoop(l=>({...l,b:now(),on:l.a!=null&&now()>l.a})),
    toggleLoop:()=>setLoop(l=>({...l,on:!l.on&&l.a!=null&&l.b!=null&&l.b>l.a})),
    clearLoop:()=>setLoop({a:null,b:null,on:false}),
    setVolume:v=>setPlayer({volume:v}),
    setBoost:b=>setPlayer({boost:b}),
  };
}
