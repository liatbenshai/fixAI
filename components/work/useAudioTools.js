'use client';
// כלי שמע נוספים לנגן: עוצמה, שיפור שמע (הגברת דיבור / ניקוי רעשים) ולולאה על קטע A-B.
// לא נוגע בפדל ובחזרה האוטומטית אחרי עצירה: רק מוסיף שרשרת שמע ומאזין לזמן.
// הכל רץ בדפדפן (Web Audio), בלי התקנות ובלי לשלוח את ההקלטה לשום מקום.
import {useEffect,useRef,useState} from 'react';
import {clampEq,clampLvl} from '../../lib/audioPrefs.js';

// שער רעשים אדפטיבי: מעריך לבד את רצפת הרעש (הרמה השקטה ביותר בעשר השניות האחרונות)
// ומנמיך קטעים שקרובים אליה, בלי לגעת בדיבור. depth = כמה דציבלים מנמיכים (0 = כבוי).
const WORKLET=`
class Gate extends AudioWorkletProcessor{
  static get parameterDescriptors(){return [{name:'depth',defaultValue:0,minValue:0,maxValue:40,automationRate:'k-rate'}];}
  constructor(){super();this.env=0;this.floor=0.05;this.g=1;}
  process(inputs,outputs,params){
    const inp=inputs[0],out=outputs[0];if(!inp||!inp.length)return true;
    const depth=params.depth[0],target=Math.pow(10,-depth/20),n=inp[0].length;
    for(let i=0;i<n;i++){
      let a=0;for(let c=0;c<inp.length;c++){const v=Math.abs(inp[c][i]);if(v>a)a=v;}
      this.env+=(a>this.env?0.02:0.0008)*(a-this.env);
      this.floor+=(this.env<this.floor?0.01:0.0000008)*(this.env-this.floor);
      const quiet=depth>0&&this.env<this.floor*3+0.0005;
      const t=quiet?target:1;
      this.g+=(t-this.g)*(t<this.g?0.003:0.01);
      for(let c=0;c<out.length;c++)out[c][i]=inp[Math.min(c,inp.length-1)][i]*this.g;
    }
    return true;
  }
}
registerProcessor('fixai-gate',Gate);
`;

export const MODES=[['off','שמע רגיל'],['speech','הגברת דיבור'],['clean','ניקוי רעשים']];
const PRESET={
  off:   {hp:20,  lp:20000,pk:0,cr:1,ct:0,  gn:1,  depth:0},
  speech:{hp:120, lp:20000,pk:5,cr:6,ct:-40,gn:2.2,depth:0},
  clean: {hp:160, lp:6500, pk:4,cr:4,ct:-35,gn:2.0,depth:16}
};

export default function useAudioTools({au,src,volume,mode,spk=1,bass=0,treble=0,lvl=1,slowOn=false,setPlayer}){
  const [loop,setLoop]=useState({a:null,b:null,on:false});
  const chain=useRef(null);
  const spkRef=useRef(spk);spkRef.current=spk;
  const eqRef=useRef({bass,treble,lvl});eqRef.current={bass,treble,lvl};
  const plain=()=>{const e=eqRef.current;return mode==='off'&&spkRef.current===1&&!e.bass&&!e.treble&&e.lvl===1;};
  const loopRef=useRef(loop);loopRef.current=loop;

  useEffect(()=>{const x=au.current;if(x)x.volume=Math.max(0,Math.min(1,volume));},[volume,src,au]);

  // שרשרת השמע נבנית רק כשמדליקים שיפור (פעם אחת לכל אלמנט), והפרמטרים מתעדכנים לפי המצב
  useEffect(()=>{
    const x=au.current;if(!x||!src)return;
    let dead=false;
    const apply=c=>{
      const p=PRESET[mode]||PRESET.off,t=c.ctx.currentTime;
      c.hp.frequency.setTargetAtTime(p.hp,t,0.05);c.lp.frequency.setTargetAtTime(p.lp,t,0.05);
      c.pk.gain.setTargetAtTime(p.pk,t,0.05);
      c.cp.ratio.value=p.cr;c.cp.threshold.value=p.ct;
      const e=eqRef.current;
      c.bs.gain.setTargetAtTime(e.bass,t,0.05);c.tr.gain.setTargetAtTime(e.treble,t,0.05);
      c.gn.gain.setTargetAtTime(p.gn*spkRef.current*e.lvl,t,0.05);
      if(c.gate)c.gate.parameters.get('depth').value=p.depth;
      if((!plain())&&c.ctx.state==='suspended')c.ctx.resume().catch(()=>{});
    };
    (async()=>{
      if(!chain.current){
        if(plain())return;
        const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
        try{
          const ctx=new AC(),s=ctx.createMediaElementSource(x);
          const hp=ctx.createBiquadFilter();hp.type='highpass';
          const lp=ctx.createBiquadFilter();lp.type='lowpass';
          const pk=ctx.createBiquadFilter();pk.type='peaking';pk.frequency.value=2800;pk.Q.value=0.8;
          const bs=ctx.createBiquadFilter();bs.type='lowshelf';bs.frequency.value=200;
          const tr=ctx.createBiquadFilter();tr.type='highshelf';tr.frequency.value=3500;
          const cp=ctx.createDynamicsCompressor();cp.knee.value=20;cp.attack.value=0.01;cp.release.value=0.2;
          const gn=ctx.createGain();
          const lim=ctx.createDynamicsCompressor();lim.threshold.value=-3;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=0.002;lim.release.value=0.1;
          let gate=null;
          try{
            const url=URL.createObjectURL(new Blob([WORKLET],{type:'application/javascript'}));
            await ctx.audioWorklet.addModule(url);URL.revokeObjectURL(url);
            gate=new AudioWorkletNode(ctx,'fixai-gate');
          }catch{gate=null;}
          const nodes=[hp,lp];if(gate)nodes.push(gate);nodes.push(pk,bs,tr,cp,gn,lim);
          s.connect(nodes[0]);for(let i=0;i<nodes.length-1;i++)nodes[i].connect(nodes[i+1]);
          lim.connect(ctx.destination);
          chain.current={ctx,hp,lp,pk,bs,tr,cp,gn,gate};
        }catch{return;}
      }
      if(!dead)apply(chain.current);
    })();
    return ()=>{dead=true;};
  },[mode,src,au,spk,bass,treble,lvl]);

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
    setMode:m=>setPlayer({audioMode:m,boost:false}),
    setBass:v=>setPlayer({bass:clampEq(v)}),setTreble:v=>setPlayer({treble:clampEq(v)}),setLvl:v=>setPlayer({lvl:clampLvl(v)}),
    toggleSlow:()=>setPlayer({slowOn:!slowOn}),
    resetEq:()=>setPlayer({bass:0,treble:0,lvl:1}),
  };
}
