'use client';
// זיהוי דוברים לפי קול: מהפסקאות המאומתות ✔ של כל דובר, ומציע דובר אחר לפסקאות שהקול שלהן דומה יותר לדובר אחר.
// ההקלטה מפוענחת בדפדפן, ורק קטעים קצרים (עד 8 שניות לפסקה) נשלחים לשרת הקול ב-Modal. אחרי ההשוואה אין שינוי בלי אישור.
import {useEffect,useRef,useState} from 'react';
import {setSpeakerOn} from '../dom.js';
import {spParas,sampLines} from './lines.js';
import {planSegments,classify,BATCH} from '../../../lib/voiceId.js';
import {classifyVoiceV2} from '../../../lib/speakerV2/classify.js';
import {planVoiceV2} from '../../../lib/speakerV2/segments.js';
import {clipQuality} from '../../../lib/speakerV2/audioQuality.js';
import {buildEvidenceReview} from '../../../lib/speakerV2/evidenceReview.js';
import {approvedChoices} from '../../../lib/speakerV2/reviewChoices.js';
import {canApplyProposal,sameLine,sameVerifiedSnapshot} from '../../../lib/speakerV2/reviewGuard.js';
import {decodeRange,pcmB64,DECODE_MAX_MB} from '../../../lib/audioDecode.js';

export function useVoiceId({ed,file,dur,getCur,ensureSpeaker,snapSp,recount,dirty,setMsg,spRef,workId,getEvidenceMeta}){
  const [vid,setVid]=useState(null);   // {phase:'ask'|'run'|'res'|'err', ...}
  const abort=useRef(null);
  const context=useRef(null);context.current={file,workId};
  useEffect(()=>{
    setVid(null);
    return ()=>abort.current?.abort();
  },[file,workId]);
  const namesNow=()=>spRef.current.map(s=>s.name).sort();
  const evidenceNow=()=>{
    const meta=getEvidenceMeta?.()||{};
    return JSON.stringify({roster:spRef.current.map(({name,full,role,label})=>({name,full,role,label})),
      client:Array.isArray(meta.client)?meta.client:[],sheet:meta.recSheet||null});
  };

  function open(){
    if(!ed.current)return;
    if(!file){setVid({phase:'err',msg:'אין הקלטה פתוחה במחשב הזה. פותחים את ההקלטה ואז מנסים שוב.'});return;}
    const lines=sampLines(ed),plan=planSegments(lines,dur||null);
    const big=file.size>DECODE_MAX_MB*1048576,cur=Math.floor((getCur&&getCur())||0);
    // קובץ גדול: ברירת מחדל חצי שעה מהמקום שבו עומדים. קובץ קטן: כל ההקלטה
    setVid({phase:'ask',big,v2Plan:planVoiceV2(lines,dur||null),lines:lines.map(l=>({speaker:l.speaker,ver:l.ver,t:l.t})),plan,from:big?cur:0,to:big?cur+1800:Math.ceil(dur||0)||1e9});
  }
  async function run(from,to,mode='legacy'){
    abort.current?.abort();
    const ac=new AbortController();abort.current=ac;
    const active=()=>abort.current===ac&&!ac.signal.aborted;
    const source={file,workId},roster=namesNow();
    const evidenceSnapshot=mode==='v2'?evidenceNow():null;
    try{
      setVid(v=>({...v,phase:'run',msg:'קוראת את ההקלטה בדפדפן',p:0}));
      const ps=spParas(ed),lines=sampLines(ed);
      let plan=(mode==='v2'?planVoiceV2:planSegments)(lines,dur||null).filter(x=>x.a>=from&&x.b<=to);
      if(!plan.length)throw new Error('אין קטעי קול מתאימים בטווח שנבחר.');
      const {data,base}=await decodeRange(file,from,to);
      if(!active())return;
      if(mode==='v2')plan=plan.filter(x=>x.a>=base&&x.b<=base+data.length/16000)
        .map(x=>({...x,quality:clipQuality(data,x.a,x.b,base)}));
      if(!plan.length)throw new Error('לא נמצאו קטעי קול שלמים בטווח שנבחר.');
      if(mode!=='v2')fetch('/api/separate?warm=1').catch(()=>{});
      const embs=new Array(plan.length).fill(null);
      for(let s=0;s<plan.length;s+=BATCH){
        if(!active())return;
        const part=plan.slice(s,s+BATCH);
        setVid(v=>({...v,msg:'משווה קולות בשרת (בהפעלה ראשונה זה לוקח כדקה)',p:s/plan.length}));
        const r=await fetch('/api/voiceid',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json'},body:JSON.stringify({segs:part.map(x=>pcmB64(data,x.a,x.b,base))})});
        if(!r.ok){let m='';try{m=(await r.json()).error;}catch(e){}throw new Error(m||('שגיאה '+r.status));}
        const j=await r.json();
        if(!active())return;
        if(!Array.isArray(j.emb)||j.emb.length!==part.length)throw new Error('שרת הקול החזיר מספר דגימות שונה מהבקשה.');
        j.emb.forEach((e,k)=>{embs[s+k]=e;});
      }
      if(!active())return;
      if(context.current.file!==file||context.current.workId!==workId)throw new Error('העבודה או ההקלטה הוחלפו. יש להריץ בדיקה חדשה.');
      const res=mode==='v2'?classifyVoiceV2(lines,plan,embs,roster):classify(lines,plan,embs);
      const diff=res.rows.filter(x=>x.status==='diff').map(x=>({...x,text:lines[x.i].text.slice(0,90),t:lines[x.i].t}));
      const cnt=s=>res.rows.filter(x=>x.status===s).length;
      const evidence=mode==='v2'?JSON.parse(evidenceSnapshot):null;
      const review=evidence?buildEvidenceReview(lines,res,evidence.roster,evidence.client,evidence.sheet,{from,to,items:plan}):[];
      setVid({phase:'res',mode,source,roster,lines,review,evidenceSnapshot,hasSheet:!!evidence?.sheet?.rows?.length,profileCount:res.profileCount,conflicts:res.conflicts||[],ok:res.ok,why:res.why,diff,same:cnt('same'),unsure:cnt('unsure'),ver:cnt('ver'),skipped:plan.length-res.rows.length,ps});
    }catch(e){
      if(!active())return;
      setVid({phase:'err',msg:e&&e.name==='AbortError'||(e&&e.message==='בוטל')?'בוטל.':'הזיהוי לפי קול נכשל: '+(e&&e.message||e)});
    }
  }
  function close(){abort.current&&abort.current.abort();vid&&vid.phase==='done'?closeDone():setVid(null);}
  function apply(idxs){
    const v=vid;if(!v||v.phase!=='res'||!idxs.length)return;
    const current=context.current;
    const ps=ed.current?spParas(ed):[],lines=ed.current?sampLines(ed):[];
    const unchanged=current.file===v.source.file&&current.workId===v.source.workId&&
      sameVerifiedSnapshot(v.lines,lines)&&v.ps.length===ps.length&&v.ps.every((p,i)=>p===ps[i]);
    const v2Safe=v.mode!=='v2'||(JSON.stringify(v.roster)===JSON.stringify(namesNow())&&
      v.lines.every((l,i)=>sameLine(l,lines[i]))&&v.evidenceSnapshot===evidenceNow());
    const chosen=v.mode==='v2'?approvedChoices(v.review,idxs):[...new Set(idxs)].map(k=>v.diff[k]).filter(Boolean);
    if(!unchanged||!v2Safe){setVid({phase:'err',msg:'התמליל, האימותים, פרטי המשתתפים, דף המקליט או ההקלטה השתנו מאז הבדיקה. יש להריץ בדיקה מחדש.'});return;}
    const eligible=chosen.filter(d=>canApplyProposal(v.lines[d.i],lines[d.i]));
    if(eligible.length)snapSp(`${eligible.length} פסקאות לפי הקול`);
    const done=[],skipped=chosen.filter(d=>!eligible.includes(d));
    for(const d of eligible){
      const p=ps[d.i];
      setSpeakerOn(p,ensureSpeaker(d.best),true,false);
      if(v.mode==='v2'&&d.referenceKind==='cluster'){
        p.dataset.spchk='קול לא מזוהה — שיוך זמני, נדרש אימות';
        p.title='לבדיקה: '+p.dataset.spchk;
      }
      p.setAttribute('data-vchg','1');
      done.push({p,from:d.speaker,to:d.best,t:d.t,text:d.text});
    }
    if(done.length){recount();dirty();setMsg(`${done.length} פסקאות הועברו באישורך, ללא אימות אוטומטי. אפשר לבטל בכרטיס הדוברים.`);}
    setVid({phase:'done',done,skipped});
  }
  // מעבר לפסקה ששונתה
  function jump(p){if(p&&p.isConnected){p.scrollIntoView({block:'center',behavior:'smooth'});p.classList.remove('vchg-flash');void p.offsetWidth;p.classList.add('vchg-flash');setTimeout(()=>p.classList.remove('vchg-flash'),1800);}}
  function closeDone(){
    setVid(v=>{if(v&&v.done)v.done.forEach(x=>{if(x.p&&x.p.isConnected)x.p.removeAttribute('data-vchg');});return null;});
  }
  return {vid,openVoiceId:open,runVoiceId:run,closeVoiceId:close,jumpVoiceId:jump,applyVoiceId:apply};
}
