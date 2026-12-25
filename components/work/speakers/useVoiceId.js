'use client';
// זיהוי דוברים לפי קול: מהפסקאות המאומתות ✔ של כל דובר, ומציע דובר אחר לפסקאות שהקול שלהן דומה יותר לדובר אחר.
// ההקלטה מפוענחת בדפדפן, ורק קטעים קצרים (עד 8 שניות לפסקה) נשלחים לשרת הקול ב-Modal. אחרי ההשוואה אין שינוי בלי אישור.
import {useRef,useState} from 'react';
import {spOf,bodyText,setSpeakerOn} from '../dom.js';
import {spParas,sampLines} from './lines.js';
import {planSegments,classify,BATCH} from '../../../lib/voiceId.js';
import {decode16k,pcmB64,DECODE_MAX_MB} from '../../../lib/audioDecode.js';

export function useVoiceId({ed,file,dur,ensureSpeaker,snapSp,recount,dirty,setMsg}){
  const [vid,setVid]=useState(null);   // {phase:'ask'|'run'|'res'|'err', ...}
  const abort=useRef(null);
  const nameOf=p=>spOf(p).textContent.replace(/:\s*$/,'');

  function open(){
    if(!ed.current)return;
    if(!file){setVid({phase:'err',msg:'אין הקלטה פתוחה במחשב הזה. פותחים את ההקלטה ואז מנסים שוב.'});return;}
    const lines=sampLines(ed),plan=planSegments(lines,dur||null);
    const ver={};lines.forEach((l,i)=>{if(l.ver&&plan.some(x=>x.i===i))ver[l.speaker]=(ver[l.speaker]||0)+1;});
    setVid({phase:'ask',ver,count:plan.length,total:lines.length,big:file.size>DECODE_MAX_MB*1048576});
  }
  async function run(){
    const ac=new AbortController();abort.current=ac;
    try{
      setVid(v=>({...v,phase:'run',msg:'קוראת את ההקלטה בדפדפן',p:0}));
      const lines=sampLines(ed),plan=planSegments(lines,dur||null);
      const data=await decode16k(file);
      fetch('/api/separate?warm=1').catch(()=>{});
      const embs=new Array(plan.length).fill(null);
      for(let s=0;s<plan.length;s+=BATCH){
        if(ac.signal.aborted)throw new Error('בוטל');
        const part=plan.slice(s,s+BATCH);
        setVid(v=>({...v,msg:'משווה קולות בשרת (בהפעלה ראשונה זה לוקח כדקה)',p:s/plan.length}));
        const r=await fetch('/api/voiceid',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json'},body:JSON.stringify({segs:part.map(x=>pcmB64(data,x.a,x.b))})});
        if(!r.ok){let m='';try{m=(await r.json()).error;}catch(e){}throw new Error(m||('שגיאה '+r.status));}
        const j=await r.json();j.emb.forEach((e,k)=>{embs[s+k]=e;});
      }
      const res=classify(lines,plan,embs);
      const ps=spParas(ed);
      const diff=res.rows.filter(x=>x.status==='diff').map(x=>({...x,text:bodyText(ps[x.i]).trim().slice(0,90),t:lines[x.i].t}));
      const cnt=s=>res.rows.filter(x=>x.status===s).length;
      setVid({phase:'res',ok:res.ok,why:res.why,diff,same:cnt('same'),unsure:cnt('unsure'),ver:cnt('ver'),skipped:lines.length-res.rows.length,ps});
    }catch(e){
      setVid({phase:'err',msg:e&&e.name==='AbortError'||(e&&e.message==='בוטל')?'בוטל.':'הזיהוי לפי קול נכשל: '+(e&&e.message||e)});
    }
  }
  function close(){abort.current&&abort.current.abort();setVid(null);}
  function apply(idxs){
    const v=vid;if(!v||v.phase!=='res'||!idxs.length)return;
    snapSp(`${idxs.length} פסקאות לפי הקול`);
    let n=0;
    idxs.forEach(k=>{const d=v.diff[k],p=v.ps[d.i];if(p&&p.isConnected&&nameOf(p)===d.speaker){setSpeakerOn(p,ensureSpeaker(d.best),true,false);n++;}});
    recount();dirty();setMsg(`${n} פסקאות עברו לדובר שהקול שלהן דומה לו. אפשר לבטל בכרטיס הדוברים.`);
    setVid(null);
  }
  return {vid,openVoiceId:open,runVoiceId:run,closeVoiceId:close,applyVoiceId:apply};
}
