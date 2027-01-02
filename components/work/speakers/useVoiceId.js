'use client';
// זיהוי דוברים לפי קול: מהפסקאות המאומתות ✔ של כל דובר, ומציע דובר אחר לפסקאות שהקול שלהן דומה יותר לדובר אחר.
// ההקלטה מפוענחת בדפדפן, ורק קטעים קצרים (עד 8 שניות לפסקה) נשלחים לשרת הקול ב-Modal. אחרי ההשוואה אין שינוי בלי אישור.
import {useEffect,useRef,useState} from 'react';
import {evidenceForQueue} from '../../../lib/reviewV2/voiceReasons.js';
import {setSpeakerOn} from '../dom.js';
import {spParas,sampLines} from './lines.js';
import {planCutEdit,applyCutEdit} from './cutEdit.js';
import {cutCompletion,sameCutSuggestion} from '../../../lib/speakerV2/cutCompletion.js';
import {isWord} from '../../../lib/hebDict.js';
import {planSegments,classify,BATCH} from '../../../lib/voiceId.js';
import {classifyVoiceV2} from '../../../lib/speakerV2/classify.js';
import {planVoiceV2} from '../../../lib/speakerV2/segments.js';
import {overlapOf} from '../../../lib/speakerV2/overlapMarks.js';
import {clipQuality} from '../../../lib/speakerV2/audioQuality.js';
import {measurePitch} from '../../../lib/speakerV2/pitchEvidence.js';
import {buildEvidenceReview} from '../../../lib/speakerV2/evidenceReview.js';
import {clientScope,memoryIdentities} from '../../../lib/speakerV2/memoryIdentity.js';
import {embeddingKey,enrollmentCandidates,fileMark,sampleId,currentMemorySamples} from '../../../lib/speakerV2/memorySamples.js';
import {readMemory,rememberSamples,forgetMemory,forgetSample,forgetSamples,emptyMemory} from '../../../lib/speakerV2/memoryStore.js';
import {attachMemoryEvidence} from '../../../lib/speakerV2/memoryEvidence.js';
import {approvedChoices} from '../../../lib/speakerV2/reviewChoices.js';
import {canApplyProposal,sameLine,sameVerifiedSnapshot} from '../../../lib/speakerV2/reviewGuard.js';
import {decodeRange,pcmB64,DECODE_MAX_MB} from '../../../lib/audioDecode.js';

export function useVoiceId({ed,file,dur,getCur,ensureSpeaker,snapSp,recount,dirty,setMsg,spRef,workId,getEvidenceMeta,getMemoryFolder,workTitle}){
  const [vid,setVid]=useState(null);   // {phase:'ask'|'run'|'res'|'err', ...}
  const abort=useRef(null),openToken=useRef(0),vidRef=useRef(vid),lastReview=useRef(null);vidRef.current=vid;
  useEffect(()=>{if(vid?.phase==='res'&&vid.mode==='v2')lastReview.current=vid;},[vid]);
  const scope=clientScope(getMemoryFolder?.());
  const context=useRef(null);context.current={file,workId,scope};
  useEffect(()=>{
    setVid(null);lastReview.current=null;
    return ()=>{openToken.current++;abort.current?.abort();};
  },[file,workId,scope]);
  const namesNow=()=>spRef.current.map(s=>s.name).sort();
  const evidenceNow=()=>{
    const meta=getEvidenceMeta?.()||{};
    return JSON.stringify({scope:clientScope(getMemoryFolder?.()),roster:spRef.current.map(({name,full,role,label,gender})=>({name,full,role,label,gender})),
      client:Array.isArray(meta.client)?meta.client:[],sheet:meta.recSheet||null});
  };

  function memorySummary(m,evidence){
    const identities=memoryIdentities(evidence.roster,evidence.client);
    const people=[...new Map(m.samples.map(s=>[s.identity,s.person]))].map(([id,name])=>({id,name,
      count:m.samples.filter(s=>s.identity===id).length,sources:m.samples.filter(s=>s.identity===id).map(s=>({id:sampleId(s),workTitle:s.workTitle,a:s.a}))}));
    return {people,count:m.samples.length,usable:m.samples.filter(s=>identities.some(i=>i.key===s.identity)).length};
  }
  async function open(){
    if(!ed.current)return;
    if(!file&&!scope){setVid({phase:'err',msg:'אין הקלטה פתוחה במחשב הזה. פותחים את ההקלטה ואז מנסים שוב.'});return;}
    const lines=sampLines(ed),plan=planSegments(lines,dur||null);
    const big=(file?.size||0)>DECODE_MAX_MB*1048576,cur=Math.floor((getCur&&getCur())||0);
    // קובץ גדול: ברירת מחדל חצי שעה מהמקום שבו עומדים. קובץ קטן: כל ההקלטה
    const token=++openToken.current,folder=getMemoryFolder?.(),folderScope=clientScope(folder);
    setVid({phase:'ask',big,memoryScope:folderScope,memoryClient:folder?.name||'',memoryLoading:!!folderScope,v2Plan:planVoiceV2(lines,dur||null),lines:lines.map(l=>({speaker:l.speaker,ver:l.ver,t:l.t,overlap:overlapOf(l)})),plan,from:big?cur:0,to:big?cur+1800:Math.ceil(dur||0)||1e9});
    if(!folderScope)return;
    try{
      const m=await readMemory(folderScope);
      if(openToken.current===token)setVid(v=>v?.phase==='ask'?{...v,memoryLoading:false,memory:memorySummary(m,JSON.parse(evidenceNow()))}:v);
    }catch(e){if(openToken.current===token)setVid(v=>v?.phase==='ask'?{...v,memoryLoading:false,memoryError:'זיכרון מקומי אינו זמין בדפדפן.'}:v);}
  }
  async function forget(request){
    const v=vidRef.current,scope=clientScope(getMemoryFolder?.());
    if(v?.phase!=='ask'||!scope||scope!==v.memoryScope||v.memoryLoading||!(request?.sample||request?.identity||request?.all===true))return;
    const token=openToken.current;
    setVid(x=>({...x,memoryLoading:true}));
    try{
      const m=request?.sample?await forgetSample(scope,request.sample):await forgetMemory(scope,request?.identity||null);
      if(openToken.current===token)setVid(x=>x?.phase==='ask'?{...x,memoryLoading:false,memory:memorySummary(m,JSON.parse(evidenceNow())),memoryError:null}:x);
    }catch(e){if(openToken.current===token)setVid(x=>x?.phase==='ask'?{...x,memoryLoading:false,memoryError:'מחיקת הזיכרון נכשלה.'}:x);}
  }
  async function run(from,to,mode='legacy',useMemory=false){
    const overlapOnly=mode==='v2-overlap',genderOnly=mode==='v2-gender';
    if(overlapOnly||genderOnly){mode='v2';useMemory=false;}
    abort.current?.abort();
    const ac=new AbortController();abort.current=ac;
    const active=()=>abort.current===ac&&!ac.signal.aborted;
    const source={file,workId,scope},roster=namesNow();
    const evidenceSnapshot=mode==='v2'?evidenceNow():null;
    try{
      setVid(v=>({...v,phase:'run',msg:'קוראת את ההקלטה בדפדפן',p:0}));
      const ps=spParas(ed),lines=sampLines(ed);
      const evidence=mode==='v2'?JSON.parse(evidenceSnapshot):null;
      const ids=evidence?memoryIdentities(evidence.roster,evidence.client):[];
      if(overlapOnly){
        const result=classifyVoiceV2(lines,[],[],roster);
        const review=buildEvidenceReview(lines,result,evidence.roster,evidence.client,evidence.sheet,{from,to,onlyOverlap:true});
        setVid({phase:'res',mode,source,roster,lines,review,evidenceSnapshot,memoryUsed:false,memoryStale:0,enroll:[],
          overlapOnly:true,hasSheet:!!evidence.sheet?.rows?.length,profileCount:0,conflicts:[],ok:true,ps});
        return;
      }
      const memoryUsed=mode==='v2'&&useMemory===true&&!!scope;
      const memory=memoryUsed?await readMemory(scope):emptyMemory();
      const currentMemory=memoryUsed?currentMemorySamples(memory.samples,{workId,file:fileMark(file),lines,plan:planVoiceV2(lines,dur||null),identities:ids}):{samples:[],stale:0};
      if(!active())return;
      let plan=(mode==='v2'?planVoiceV2:planSegments)(lines,dur||null).filter(x=>x.a>=from&&x.b<=to);
      if(!plan.length&&!genderOnly)throw new Error('אין קטעי קול מתאימים בטווח שנבחר.');
      const {data,base}=plan.length?await decodeRange(file,from,to):{data:new Float32Array(0),base:0};
      if(!active())return;
      if(mode==='v2')plan=plan.filter(x=>x.a>=base&&x.b<=base+data.length/16000)
        .map(x=>({...x,quality:clipQuality(data,x.a,x.b,base)}));
      if(mode==='v2'){
        for(let s=0;s<plan.length;s++){
          if(!active())return;
          const x=plan[s];
          if(x.quality.usable)x.pitch=measurePitch(data,x.a,x.b,base);
          if(s%12===0){setVid(v=>({...v,msg:'מנתחת תדר קול מקומית בדפדפן',p:s/plan.length}));await new Promise(resolve=>setTimeout(resolve,0));}
        }
      }
      if(!active())return;
      if(genderOnly){
        const result={rows:plan.map(clip=>({i:clip.i,clip}))};
        const review=buildEvidenceReview(lines,result,evidence.roster,evidence.client,evidence.sheet,{from,to,items:plan,onlyGender:true,end:dur||null});
        setVid({phase:'res',mode,source,roster,lines,review,evidenceSnapshot,memoryUsed:false,memoryStale:0,enroll:[],genderOnly:true,
          hasSheet:!!evidence.sheet?.rows?.length,profileCount:0,conflicts:[],ok:true,ps,pitchCount:plan.filter(x=>x.pitch).length});
        return;
      }
      if(!plan.length)throw new Error('לא נמצאו קטעי קול שלמים בטווח שנבחר.');
      if(mode!=='v2')fetch('/api/separate?warm=1').catch(()=>{});
      const embs=new Array(plan.length).fill(null);let model=null;
      for(let s=0;s<plan.length;s+=BATCH){
        if(!active())return;
        const part=plan.slice(s,s+BATCH);
        setVid(v=>({...v,msg:'משווה קולות בשרת (בהפעלה ראשונה זה לוקח כדקה)',p:s/plan.length}));
        const r=await fetch('/api/voiceid',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json'},body:JSON.stringify({segs:part.map(x=>pcmB64(data,x.a,x.b,base))})});
        if(!r.ok){let m='';try{m=(await r.json()).error;}catch(e){}throw new Error(m||('שגיאה '+r.status));}
        const j=await r.json();
        if(!active())return;
        if(!Array.isArray(j.emb)||j.emb.length!==part.length)throw new Error('שרת הקול החזיר מספר דגימות שונה מהבקשה.');
        if(mode==='v2'){
          const key=embeddingKey(j);
          if(model!==null&&model!==key)throw new Error('גרסת מנוע הקול השתנתה תוך כדי הבדיקה.');
          model=key;
        }
        j.emb.forEach((e,k)=>{embs[s+k]=e;});
      }
      if(!active())return;
      if(context.current.file!==file||context.current.workId!==workId||context.current.scope!==scope)throw new Error('העבודה או ההקלטה הוחלפו. יש להריץ בדיקה חדשה.');
      const res=mode==='v2'?classifyVoiceV2(lines,plan,embs,roster):classify(lines,plan,embs);
      const diff=res.rows.filter(x=>x.status==='diff').map(x=>({...x,text:lines[x.i].text.slice(0,90),t:lines[x.i].t}));
      const cnt=s=>res.rows.filter(x=>x.status===s).length;
      const memoryReport=memoryUsed?attachMemoryEvidence(res,lines,plan,embs,{samples:currentMemory.samples,scope,identities:ids,model,file:fileMark(file)}):null;
      const enroll=evidence&&scope?enrollmentCandidates({lines,items:plan,embs,identities:ids,workId,workTitle,file,scope,model,conflicts:res.conflicts}):[];
      const review=evidence?buildEvidenceReview(lines,res,evidence.roster,evidence.client,evidence.sheet,{from,to,items:plan,end:dur||null}):[];
      setVid({phase:'res',mode,source,roster,lines,review,evidenceSnapshot,memoryUsed,memoryRevision:memory.revision,memoryReport,memoryStale:currentMemory.stale,memoryStaleIds:currentMemory.staleIds||[],enroll,memoryScope:scope,memoryClient:getMemoryFolder?.()?.name||'',hasSheet:!!evidence?.sheet?.rows?.length,profileCount:res.profileCount,conflicts:res.conflicts||[],ok:res.ok,why:res.why,diff,same:cnt('same'),unsure:cnt('unsure'),ver:cnt('ver'),skipped:plan.length-res.rows.length,ps});
    }catch(e){
      if(!active())return;
      setVid({phase:'err',msg:e&&e.name==='AbortError'||(e&&e.message==='בוטל')?'בוטל.':'הזיהוי לפי קול נכשל: '+(e&&e.message||e)});
    }
  }
  function close(){openToken.current++;abort.current&&abort.current.abort();vid&&vid.phase==='done'?closeDone():setVid(null);}
  function currentReview(v){
    const current=context.current;
    const ps=ed.current?spParas(ed):[],lines=ed.current?sampLines(ed):[];
    const unchanged=current.file===v.source.file&&current.workId===v.source.workId&&current.scope===v.source.scope&&
      sameVerifiedSnapshot(v.lines,lines)&&v.ps.length===ps.length&&v.ps.every((p,i)=>p===ps[i]);
    const v2Safe=v.mode!=='v2'||(JSON.stringify(v.roster)===JSON.stringify(namesNow())&&
      v.lines.every((l,i)=>sameLine(l,lines[i]))&&v.evidenceSnapshot===evidenceNow());
    return unchanged&&v2Safe?{ps,lines}:null;
  }
  // שימוש חוזר בראיות של בדיקה שכבר בוצעה, ללא קריאה נוספת למודל או לשרת.
  async function reviewEvidenceForQueue(){
    const v=lastReview.current;
    let valid=!!v&&!!currentReview(v);
    if(valid&&v.memoryUsed){
      try{valid=(await readMemory(v.memoryScope)).revision===v.memoryRevision&&!!currentReview(v);}catch(e){valid=false;}
    }
    const ps=[...ed.current.querySelectorAll('p')],heads=spParas(ed),indices=new Map(ps.map((p,i)=>[p,i]));
    if(valid)return {rows:v.review.map(r=>evidenceForQueue(indices.get(v.ps[r.i]),r)),source:v.overlapOnly?'סקירת חפיפה קיימת (ללא ניתוח קול)':v.genderOnly?'בדיקת תדר וזכר/נקבה מקומית קיימת':v.memoryUsed?'בדיקת קול וזיכרון תקפה מסבב קודם':'בדיקת דוברים תקפה מסבב קודם'};
    const meta=getEvidenceMeta?.()||{},lines=sampLines(ed);
    const review=buildEvidenceReview(lines,{rows:[]},spRef.current,meta.client||[],meta.recSheet||null,{end:dur||null});
    return {rows:review.map(r=>evidenceForQueue(indices.get(heads[r.i]),r)),source:v?'בדיקת הקול הקודמת אינה בתוקף; מוצגות רק ראיות מקומיות של תוכן, דף מקליט וזכר/נקבה לפי הרשימה':'ראיות מקומיות של תוכן, דף מקליט וזכר/נקבה לפי הרשימה (לא הורצה בדיקת קול)'};
  }
  async function forgetStale(){
    const v=vidRef.current;
    if(v?.phase!=='res'||!v.memoryStaleIds?.length||v.memorySaving||!currentReview(v))return;
    setVid(x=>({...x,memorySaving:true}));
    try{
      await forgetSamples(v.memoryScope,v.memoryStaleIds);
      setVid(x=>x?.phase==='res'&&x.source===v.source?{...x,memorySaving:false,memoryStale:0,memoryStaleIds:[],
        memorySaveMessage:'הדגימות שאינן תואמות עוד לאימותים נמחקו. כדי להחיל הצעות יש להריץ מחדש.'}:x);
    }catch(e){setVid(x=>x?.phase==='res'&&x.source===v.source?{...x,memorySaving:false,memorySaveMessage:'מחיקת הדגימות נכשלה.'}:x);}
  }
  async function remember(ids){
    const v=vidRef.current;
    if(v?.phase!=='res'||v.mode!=='v2'||!v.memoryScope||v.memorySaving||!ids.length)return;
    if(!currentReview(v)){setVid({phase:'err',msg:'הראיות השתנו. יש להריץ את הבדיקה מחדש לפני שמירה.'});return;}
    const set=new Set(ids),selected=v.enroll.filter(s=>set.has(s.id));
    if(!selected.length)return;
    setVid(x=>({...x,memorySaving:true}));
    try{
      const r=await rememberSamples(v.memoryScope,selected);
      setVid(x=>x?.phase==='res'&&x.source===v.source?{...x,memorySaving:false,
        memorySaveMessage:`נשמרו ${r.saved} דגימות. ${r.duplicates} כפולות, ${r.rejected} לא נשמרו (סתירה או מגבלת המאגר).${v.memoryUsed&&r.saved?' כדי להחיל הצעות יש להריץ מחדש עם הזיכרון המעודכן.':''}`}:x);
    }catch(e){setVid(x=>x?.phase==='res'&&x.source===v.source?{...x,memorySaving:false,memorySaveMessage:'לא ניתן לשמור את הדגימות בדפדפן.'}:x);}
  }
  async function apply(idxs){
    const v=vidRef.current;if(!v||v.phase!=='res'||v.memorySaving||!idxs.length)return;
    if(v.memoryUsed){
      try{
        const m=await readMemory(v.memoryScope);
        if(vidRef.current!==v)return;
        if(m.revision!==v.memoryRevision){setVid({phase:'err',msg:'זיכרון הקול השתנה לאחר הבדיקה. יש להריץ מחדש.'});return;}
      }catch(e){if(vidRef.current===v)setVid({phase:'err',msg:'לא ניתן לבדוק את תוקף זיכרון הקול. יש להריץ מחדש.'});return;}
    }
    const current=currentReview(v);
    const chosen=v.mode==='v2'?approvedChoices(v.review,idxs):[...new Set(idxs)].map(k=>v.diff[k]).filter(Boolean);
    if(!current){setVid({phase:'err',msg:'התמליל, האימותים, פרטי המשתתפים, דף המקליט, הלקוח או ההקלטה השתנו. יש להריץ בדיקה מחדש.'});return;}
    const {ps,lines}=current;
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
  function applyCuts(indexes){
    const v=vidRef.current;
    if(v?.phase!=='res'||v.mode!=='v2'||v.memorySaving||!indexes.length)return;
    const current=currentReview(v);
    if(!current){setVid({phase:'err',msg:'התמליל או הראיות השתנו. יש להריץ את הבדיקה מחדש לפני השלמת קטיעה.'});return;}
    const {ps,lines}=current,selected=new Set(indexes),edits=[];
    for(const row of v.review){
      if(!selected.has(row.i)||!row.cut)continue;
      const now=cutCompletion(lines,row.i,isWord);
      if(!sameCutSuggestion(row.cut,now))continue;
      const edit=planCutEdit(ps[row.i],now);
      if(edit)edits.push(edit);
    }
    if(!edits.length){setVid({phase:'err',msg:'לא נמצאה השלמה תקפה בצומת טקסט נקי. אפשר להשלים ידנית לאחר האזנה.'});return;}
    snapSp('השלמת מילה קטועה באישור');
    let done=0;for(const edit of edits)if(applyCutEdit(edit))done++;
    if(done){recount();dirty();}
    setVid(null);
    setMsg(`הושלמו ${done} מילים באישורך. ${selected.size-done?selected.size-done+' לא שונו; יש לבדוק ידנית. ':''}השינויים מסומנים בירוק וניתנים לביטול בכרטיס הדוברים. הצעות דוברים לא הוחלו.`);
  }
  // מעבר לפסקה ששונתה
  function jump(p){if(p&&p.isConnected){p.scrollIntoView({block:'center',behavior:'smooth'});p.classList.remove('vchg-flash');void p.offsetWidth;p.classList.add('vchg-flash');setTimeout(()=>p.classList.remove('vchg-flash'),1800);}}
  function jumpReview(i){
    const v=vidRef.current,current=v?.phase==='res'&&currentReview(v);
    if(!current||!current.ps[i]){setVid({phase:'err',msg:'התמליל או הראיות השתנו. יש להריץ בדיקה מחדש.'});return;}
    close();jump(current.ps[i]);
  }
  function closeDone(){
    setVid(v=>{if(v&&v.done)v.done.forEach(x=>{if(x.p&&x.p.isConnected)x.p.removeAttribute('data-vchg');});return null;});
  }
  return {vid,reviewEvidenceForQueue,openVoiceId:open,runVoiceId:run,closeVoiceId:close,jumpVoiceId:jump,jumpReview,applyVoiceId:apply,applyCutCompletions:applyCuts,rememberVoiceSamples:remember,forgetVoiceMemory:forget,forgetStaleVoiceSamples:forgetStale};
}
