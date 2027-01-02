'use client';
import {useEffect,useRef,useState} from 'react';
import {caretToStart} from './dom.js';
import {matches} from '../../lib/shortcuts.js';
import {DEFAULT_LEAD} from '../../lib/finalCheck.js';
import {parseLines,tsSeconds} from '../../lib/engine.js';
import {compareSpeech} from '../../lib/fidelityV2/compare.js';
import {buildReviewQueue,reviewFilter,sameReviewRow} from '../../lib/reviewV2/queue.js';
import {historyReviewFind} from '../../lib/learningV2/historyReviewFind.js';
import {readReviewRows} from '../../lib/reviewV2/rows.js';
import {reviewWindow} from '../../lib/reviewV2/playback.js';
import {isProvisional} from '../../lib/speakerV2/policy.js';
import ReviewQueuePanel from './ReviewQueuePanel.js';

const generic=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
export default function useFinalCheck({ed,au,src,workId,workName,historyModel,settings,setSettings,paraTimes,rangesNow,rules,raw,baseline,getEvidence,disableSolo,onVerify,setMsg}){
  const [run,setRun]=useState(null),[filter,setFilter]=useState('all'),[remaining,setRemaining]=useState(false),[page,setPage]=useState(0),[sourceChoice,setSourceChoice]=useState('none');
  const R=useRef(null);R.current=run;
  const request=useRef(0),cleanupPlay=useRef(null),F=useRef({});
  const lead=+(settings.finalCheck?.lead)||DEFAULT_LEAD;
  const rows=()=>readReviewRows(paraTimes(),rules||[]);
  function stop(){
    if(cleanupPlay.current){const fn=cleanupPlay.current;cleanupPlay.current=null;fn();}
    setRun(r=>r?{...r,playing:false}:r);
  }
  function close(){request.current++;stop();setRun(null);}
  function currentRow(item){
    if(!item?.p||!ed.current?.contains(item.p))return null;
    const live=rows()[item.row];
    return live?.p===item.p&&sameReviewRow(item,live)?live:null;
  }
  async function scan(choice=sourceChoice){
    if(!ed.current)return;
    stop();const token=++request.current,snapshot=rows();
    setRun({busy:true,items:[],statuses:{},id:null,playing:false});setPage(0);
    try{
      let e={rows:[],source:'לא התקבלו ראיות דוברים'};
      try{e=await getEvidence();}catch(err){e.source='ראיות דוברים לא זמינות; מוצגים הסימונים הקיימים בלבד';}
      if(token!==request.current)return;
      const live=rows();
      if(live.length!==snapshot.length||live.some((r,i)=>r.p!==snapshot[i].p||!sameReviewRow(snapshot[i],r))){
        setRun({items:[],statuses:{},error:'התמליל השתנה בזמן הסריקה. רענני את הרשימה.'});return;
      }
      let changes=[],note='';
      if(choice!=='none'){
        const source=choice==='raw'&&raw?.trim()?parseLines(raw,raw.split('\n').map(tsSeconds)).map(l=>({text:l.content,t:l.t})):choice==='baseline'&&baseline?.trim()?[{text:baseline}]:[];
        if(source.length){const result=compareSpeech(source,snapshot,250);changes=result.changes;note=' · הבדלים בין נוסחים אינם בהכרח טעויות'+(result.omitted?' (עוד '+result.omitted+' הבדלים לא מוצגים)':'');}
      }
      const history=historyReviewFind(snapshot,historyModel,{workId,workName,rules,settings});
      if(history.status==='active')note+=' · ראיות מהארכיון: '+history.findings.length+' הצעות הקשר';
      else if(history.status==='source')note+=' · עבודה זו שימשה מקור לסריקה, לכן לא מוצגות בה ראיות ממנה';
      else note+=' · הצעות מהארכיון אינן מופעלות (בלשונית הזיכרון)';
      const items=buildReviewQueue(snapshot,changes,e.rows,history.findings);
      setRun({items,statuses:{},id:items[0]?.id,source:e.source+note,playing:false});
    }catch(err){if(token===request.current)setRun({items:[],statuses:{},error:'לא ניתן להשלים את הסריקה. נסי לרענן את הרשימה.'});}
  }
  function start(){setFilter('all');setRemaining(false);scan();}
  function select(item){stop();setRun(r=>r?{...r,id:item.id}:r);}
  const list=()=>reviewFilter(R.current?.items||[],filter,R.current?.statuses,remaining);
  const activeItem=()=>{const v=list();return v.find(x=>x.id===R.current?.id)||v[0];};
  function play(item){
    stop();
    if(item.p&&!currentRow(item)){setMsg('הפסקה השתנתה. רענני את רשימת הבדיקה לפני האזנה.');return;}
    const x=au.current,w=src&&x?reviewWindow(item,lead,rangesNow(),x.duration):null;
    if(!w){setMsg('אין זמן השמעה תקף בטווח שנבחר, או שאין הקלטה פתוחה.');return;}
    if(!Number.isFinite(x.duration)||x.duration<=0){setMsg('המתיני לטעינת משך ההקלטה.');return;}
    disableSolo();x.pause();
    const end=()=>stop();
    const tick=()=>{if(x.currentTime>=w.stop||x.currentTime<w.start-.25)stop();};
    x.addEventListener('timeupdate',tick);x.addEventListener('ended',end);x.addEventListener('pause',end);
    const cleanup=()=>{x.removeEventListener('timeupdate',tick);x.removeEventListener('ended',end);x.removeEventListener('pause',end);x.pause();};
    cleanupPlay.current=cleanup;
    x.currentTime=w.start;
    item.p?.scrollIntoView({block:'center'});
    setRun(r=>r?{...r,id:item.id,playing:true}:r);
    if(w.truncated)setMsg('מושמע חלק מהפסקה בלבד לפי גבולות הטווח ומשך ההאזנה.');
    x.play().catch(()=>{if(cleanupPlay.current===cleanup){stop();setMsg('לא ניתן להתחיל את ההשמעה.');}});
  }
  function mark(item,status){
    if(item.p&&!currentRow(item)){setMsg('הפסקה השתנתה. רענני את הרשימה.');return;}
    stop();const v=list(),i=v.findIndex(x=>x.id===item.id),next=v[i+1]||v[i-1];
    setRun(r=>r?{...r,statuses:{...r.statuses,[item.id]:status},id:next?.id||item.id}:r);
  }
  function jump(item){const p=currentRow(item)?.p;if(!p){setMsg('הפסקה השתנתה או שמיקומה אינו ידוע.');return;}close();caretToStart(p);p.scrollIntoView({block:'center'});}
  const canVerify=item=>!!item?.speaker&&!item.verified&&!generic.test(item.speaker)&&!isProvisional(item.speaker)&&item.reasons.some(r=>r.kind==='speaker'||r.kind==='voice');
  function verify(item){
    const p=currentRow(item)?.p;if(!p||!canVerify(item)){setMsg('אין פסקה תקפה לאימות, או שהראיות השתנו.');return;}
    stop();
    if(!window.confirm('האם זיהית בוודאות את קולו של "'+item.speaker+'"? פעולה זו תסמן במפורש את הדובר בפסקה כמאומת.'))return;
    onVerify(p);scan();
  }
  F.current={start,close,play,stop,mark,jump,activeItem,settings};
  useEffect(()=>{
    const h=e=>{
      const f=F.current,r=R.current;
      if(!r){if(matches(f.settings,'finalStart',e)){e.preventDefault();f.start();}return;}
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();f.close();return;}
      if(r.busy||/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target?.tagName)||e.target?.isContentEditable)return;
      const item=f.activeItem();if(!item)return;
      if(matches(f.settings,'finalOk',e))f.mark(item,'reviewed');
      else if(matches(f.settings,'finalSkip',e))f.mark(item,'skipped');
      else if(matches(f.settings,'finalFix',e))f.jump(item);
      else if(matches(f.settings,'finalReplay',e))f.play(item);
      else if(e.code==='Space'&&!e.ctrlKey&&!e.altKey){r.playing?f.stop():f.play(item);}
      else return;
      e.preventDefault();e.stopPropagation();
    };
    window.addEventListener('keydown',h,true);return()=>window.removeEventListener('keydown',h,true);
  },[]);
  useEffect(()=>{close();return()=>{request.current++;if(cleanupPlay.current){cleanupPlay.current();cleanupPlay.current=null;}};},[workId,src]);
  const el=run?<ReviewQueuePanel run={run} lead={lead} setLead={v=>setSettings({finalCheck:{...(settings.finalCheck||{}),lead:v}})}
    filter={filter} setFilter={v=>{stop();setFilter(v);setPage(0);}} remaining={remaining} setRemaining={v=>{stop();setRemaining(v);setPage(0);}}
    page={page} setPage={setPage} select={select} play={play} stop={stop} close={close}
    onReview={item=>mark(item,'reviewed')} onSkip={item=>mark(item,'skipped')} onJump={jump} onVerify={verify} canVerify={canVerify}
    scan={()=>scan()} sourceChoice={sourceChoice} setSourceChoice={v=>{setSourceChoice(v);scan(v);}} hasRaw={!!raw?.trim()} hasBaseline={!!baseline?.trim()}/>:null;
  return {start,el,active:!!run};
}
