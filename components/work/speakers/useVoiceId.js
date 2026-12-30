'use client';
// זיהוי דוברים לפי קול: מהפסקאות המאומתות ✔ של כל דובר, ומציע דובר אחר לפסקאות שהקול שלהן דומה יותר לדובר אחר.
// ההקלטה מפוענחת בדפדפן, ורק קטעים קצרים (עד 8 שניות לפסקה) נשלחים לשרת הקול ב-Modal. אחרי ההשוואה אין שינוי בלי אישור.
import {useRef,useState} from 'react';
import {spOf,bodyText,setSpeakerOn} from '../dom.js';
import {spParas,sampLines} from './lines.js';
import {planSegments,classify,BATCH} from '../../../lib/voiceId.js';
import {decodeRange,pcmB64,DECODE_MAX_MB} from '../../../lib/audioDecode.js';

export function useVoiceId({ed,file,dur,getCur,ensureSpeaker,snapSp,recount,dirty,setMsg}){
  const [vid,setVid]=useState(null);   // {phase:'ask'|'run'|'res'|'err', ...}
  const abort=useRef(null);
  const nameOf=p=>spOf(p).textContent.replace(/:\s*$/,'');

  function open(){
    if(!ed.current)return;
    if(!file){setVid({phase:'err',msg:'אין הקלטה פתוחה במחשב הזה. פותחים את ההקלטה ואז מנסים שוב.'});return;}
    const lines=sampLines(ed),plan=planSegments(lines,dur||null);
    const big=file.size>DECODE_MAX_MB*1048576,cur=Math.floor((getCur&&getCur())||0);
    // קובץ גדול: ברירת מחדל חצי שעה מהמקום שבו עומדים. קובץ קטן: כל ההקלטה
    setVid({phase:'ask',big,lines:lines.map(l=>({speaker:l.speaker,ver:l.ver,t:l.t})),plan,from:big?cur:0,to:big?cur+1800:Math.ceil(dur||0)||1e9});
  }
  async function run(from,to){
    const ac=new AbortController();abort.current=ac;
    try{
      setVid(v=>({...v,phase:'run',msg:'קוראת את ההקלטה בדפדפן',p:0}));
      const lines=sampLines(ed),plan=planSegments(lines,dur||null).filter(x=>x.a>=from&&x.b<=to);
      const {data,base}=await decodeRange(file,from,to);
      fetch('/api/separate?warm=1').catch(()=>{});
      const embs=new Array(plan.length).fill(null);
      for(let s=0;s<plan.length;s+=BATCH){
        if(ac.signal.aborted)throw new Error('בוטל');
        const part=plan.slice(s,s+BATCH);
        setVid(v=>({...v,msg:'משווה קולות בשרת (בהפעלה ראשונה זה לוקח כדקה)',p:s/plan.length}));
        const r=await fetch('/api/voiceid',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json'},body:JSON.stringify({segs:part.map(x=>pcmB64(data,x.a,x.b,base))})});
        if(!r.ok){let m='';try{m=(await r.json()).error;}catch(e){}throw new Error(m||('שגיאה '+r.status));}
        const j=await r.json();j.emb.forEach((e,k)=>{embs[s+k]=e;});
      }
      const res=classify(lines,plan,embs);
      const ps=spParas(ed);
      const diff=res.rows.filter(x=>x.status==='diff').map(x=>({...x,text:bodyText(ps[x.i]).trim().slice(0,90),t:lines[x.i].t}));
      const cnt=s=>res.rows.filter(x=>x.status===s).length;
      setVid({phase:'res',ok:res.ok,why:res.why,diff,same:cnt('same'),unsure:cnt('unsure'),ver:cnt('ver'),skipped:plan.length-res.rows.length,ps});
    }catch(e){
      setVid({phase:'err',msg:e&&e.name==='AbortError'||(e&&e.message==='בוטל')?'בוטל.':'הזיהוי לפי קול נכשל: '+(e&&e.message||e)});
    }
  }
  function close(){abort.current&&abort.current.abort();vid&&vid.phase==='done'?closeDone():setVid(null);}
  function apply(idxs){
    const v=vid;if(!v||v.phase!=='res'||!idxs.length)return;
    snapSp(`${idxs.length} פסקאות לפי הקול`);
    const done=[],skipped=[];
    idxs.forEach(k=>{const d=v.diff[k],p=v.ps[d.i];
      if(p&&p.isConnected&&nameOf(p)===d.speaker){setSpeakerOn(p,ensureSpeaker(d.best),true,false);p.setAttribute('data-vchg','1');done.push({p,from:d.speaker,to:d.best,t:d.t,text:d.text});}
      else skipped.push(d);});
    recount();dirty();setMsg(`${done.length} פסקאות עברו לדובר שהקול שלהן דומה לו. אפשר לבטל בכרטיס הדוברים.`);
    setVid({phase:'done',done,skipped});
  }
  // מעבר לפסקה ששונתה
  function jump(p){if(p&&p.isConnected){p.scrollIntoView({block:'center',behavior:'smooth'});p.classList.remove('vchg-flash');void p.offsetWidth;p.classList.add('vchg-flash');setTimeout(()=>p.classList.remove('vchg-flash'),1800);}}
  function closeDone(){
    setVid(v=>{if(v&&v.done)v.done.forEach(x=>{if(x.p&&x.p.isConnected)x.p.removeAttribute('data-vchg');});return null;});
  }
  return {vid,openVoiceId:open,runVoiceId:run,closeVoiceId:close,jumpVoiceId:jump,applyVoiceId:apply};
}
