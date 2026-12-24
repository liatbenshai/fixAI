'use client';
// בדיקה סופית בקול: מנגנת ברצף רק את הפסקאות המסומנות (לבדיקה, דובר לא בטוח, מילה חשודה), לפי זמן,
// כל אחת עם כמה שניות לפניה, והטקסט מוצג בזמן ההשמעה. מקש אחד לפעולה: נכון / תקני / דלגי.
// זו בדיקה נוספת ולא תחליף להאזנה מלאה. הלוגיקה הטהורה ב-lib/finalCheck.js.
import {useState,useRef,useEffect} from 'react';
import {paraOf,spOf,isUnsure,setUnsure,caretToStart} from './dom.js';
import {matches,combosOf,showCombo} from '../../lib/shortcuts.js';
import {reasonsOf,sortItems,windowOf,summaryText,LEAD_OPTIONS,DEFAULT_LEAD} from '../../lib/finalCheck.js';
import {clock} from '../../lib/range.js';

const keyName=(st,id)=>combosOf(st,id).map(c=>c==='Enter'?'Enter':showCombo(c)).join(' / ');

// הטקסט של פסקה, עם המילים החשודות מודגשות
function segsOf(p){
  const out=[];
  p.childNodes.forEach(n=>{
    if(n.nodeType===1&&(n.matches('b.sp')))return;
    out.push({text:n.textContent,mark:n.nodeType===1&&n.matches('mark.lrn-f')});
  });
  return out;
}
const infoOf=p=>({chk:p.dataset.spchk||(p.hasAttribute('data-spchk')?true:''),unsure:isUnsure(p),words:[...p.querySelectorAll('mark.lrn-f')].map(m=>m.textContent)});
// הסרת כל הסימונים מהפסקה. הדובר נשאר, והמילים נשארות כמו שהן
function clearMarks(p){
  p.removeAttribute('data-spchk');
  if(isUnsure(p))setUnsure(p,false);
  else if(p.title&&/^לבדיקה/.test(p.title))p.removeAttribute('title');
  p.querySelectorAll('mark.lrn-f').forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));
  p.normalize();
}

export default function useFinalCheck({ed,au,src,settings,setSettings,paraTimes,seekTo,dirty,recount,setMsg,rangeStart}){
  const [run,setRun]=useState(null);   // {items,i,mode:'play'|'wait'|'edit'|'done',ok,fixed,skipped,text}
  const R=useRef(null);R.current=run;
  const SetRef=useRef(settings);SetRef.current=settings;
  const lead=+(settings.finalCheck&&settings.finalCheck.lead)||DEFAULT_LEAD;
  const leadRef=useRef(lead);leadRef.current=lead;
  const stopAt=useRef(null);

  function build(){
    const {ps,ts,end}=paraTimes();
    const items=[];
    ps.forEach((p,i)=>{
      if(!spOf(p)&&!p.querySelector('mark.lrn-f'))return;
      if(!reasonsOf(infoOf(p)).length)return;
      items.push({p,t:ts[i],end:i+1<ts.length?ts[i+1]:end});
    });
    return sortItems(items);
  }
  // משמיעים את הפריט i: מתחילים כמה שניות לפניו ועוצרים בסופו
  function playItem(items,i,patch){
    const it=items[i];const x=au.current;
    const w=windowOf(it,leadRef.current,rangeStart());
    stopAt.current=w.stop;
    try{it.p.scrollIntoView({block:'center',behavior:'smooth'});}catch(e){}
    if(x&&x.src){x.currentTime=w.start;x.play().catch(()=>{});}
    setRun(r=>({...(r||{}),...patch,items,i,mode:'play'}));
  }
  function start(){
    if(!src){setMsg('בדיקה סופית בקול צריכה הקלטה פתוחה. קודם פותחים את ההקלטה.');return;}
    const items=build();
    if(!items.length){setMsg('אין בתמליל סימונים לבדיקה (לבדיקה, דובר לא בטוח או מילים חשודות), אז אין מה לנגן.');return;}
    playItem(items,0,{ok:0,fixed:0,skipped:0,total:items.length});
  }
  function pauseNow(){const x=au.current;if(x&&!x.paused)x.pause();stopAt.current=null;}
  function close(){pauseNow();setRun(null);}
  function finishOr(items,i,patch){
    if(i+1>=items.length){
      pauseNow();const r={...(R.current||{}),...patch};
      setRun({...r,items,i,mode:'done',text:summaryText(r)});
      return;
    }
    playItem(items,i+1,patch);
  }
  function act(kind){
    const r=R.current;if(!r||r.mode==='done'||r.mode==='edit')return;
    pauseNow();const it=r.items[r.i];
    if(kind==='ok'){clearMarks(it.p);recount();dirty();finishOr(r.items,r.i,{ok:r.ok+1});}
    else if(kind==='skip')finishOr(r.items,r.i,{skipped:r.skipped+1});
    else if(kind==='fix'){
      setRun({...r,mode:'edit'});
      caretToStart(it.p);it.p.scrollIntoView({block:'center'});
    }
  }
  // בסיום התיקון (Ctrl+Enter): הסימון יורד והבדיקה ממשיכה לפריט הבא
  function afterFix(){
    const r=R.current;if(!r||r.mode!=='edit')return;
    const it=r.items[r.i];clearMarks(it.p);recount();dirty();
    finishOr(r.items,r.i,{fixed:r.fixed+1});
  }
  function replay(){const r=R.current;if(r&&(r.mode==='play'||r.mode==='wait'))playItem(r.items,r.i,{});}
  function setLead(v){setSettings({finalCheck:{...(SetRef.current.finalCheck||{}),lead:v}});}

  const F=useRef({});F.current={start,act,afterFix,replay,close};
  // עצירה בסוף הפסקה
  useEffect(()=>{
    const x=au.current;if(!x||!run||run.mode!=='play')return;
    const h=()=>{if(stopAt.current!=null&&x.currentTime>=stopAt.current){x.pause();stopAt.current=null;setRun(r=>r&&r.mode==='play'?{...r,mode:'wait'}:r);}};
    x.addEventListener('timeupdate',h);return()=>x.removeEventListener('timeupdate',h);
  },[run&&run.mode,run&&run.i]);

  // מקשים (לפני כל השאר, כדי ש-Enter לא יפתח פסקה חדשה בתמליל)
  useEffect(()=>{
    const h=e=>{
      const st=SetRef.current,r=R.current;
      if(!r){if(matches(st,'finalStart',e)){e.preventDefault();F.current.start();}return;}
      if(r.mode==='edit'){
        if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();F.current.afterFix();}
        else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setRun({...r,mode:'wait'});}
        return;
      }
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();F.current.close();return;}
      if(e.target&&/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
      const hit=id=>matches(st,id,e);
      if(hit('finalOk'))F.current.act('ok');else if(hit('finalFix'))F.current.act('fix');else if(hit('finalSkip'))F.current.act('skip');
      else if(hit('finalReplay'))F.current.replay();
      else if(e.code==='Space'&&!e.ctrlKey&&!e.altKey){const x=au.current;if(x&&r.mode==='play'&&!x.paused){x.pause();stopAt.current=null;setRun({...r,mode:'wait'});}else F.current.replay();}
      else return;
      e.preventDefault();e.stopPropagation();
    };
    window.addEventListener('keydown',h,true);return()=>window.removeEventListener('keydown',h,true);
    // eslint-disable-next-line
  },[]);
  useEffect(()=>()=>{pauseNow();},[]);   // eslint-disable-line

  let el=null;
  if(run){
    const it=run.items[run.i];
    const st=settings;
    const live=it&&it.p.isConnected;
    const sp=live&&spOf(it.p);
    const reasons=live?reasonsOf(infoOf(it.p)):[];
    el=(
      <div className="fcheck" role="dialog" aria-label="בדיקה סופית בקול" dir="rtl">
        {run.mode==='done'?<>
          <div className="fc-head"><b>בדיקה סופית בקול</b></div>
          <p className="fc-sum">{run.text}</p>
          <div className="fc-btns"><button className="btn btn-primary btn-sm" onClick={close}>סגירה</button></div>
        </>:<>
          <div className="fc-head">
            <b>בדיקה סופית בקול</b>
            <span className="fc-pos">{run.i+1} מתוך {run.total}{it?' · '+clock(it.t):''}</span>
            <label className="fc-lead" title="כמה שניות להקדים לפני תחילת הפסקה">לפני: <select value={lead} onChange={e=>setLead(+e.target.value)}>
              {LEAD_OPTIONS.map(v=><option key={v} value={v}>{v} שנ׳</option>)}</select></label>
            <button type="button" className="lnk" onClick={close} title="Esc">יציאה</button>
          </div>
          {live?<>
            <div className="fc-reasons">{reasons.map(r=><span key={r.kind} className={'fc-r '+r.kind}>{r.label}</span>)}</div>
            <div className="fc-text">{sp&&<b>{sp.textContent} </b>}{segsOf(it.p).map((s,k)=>s.mark?<mark key={k}>{s.text}</mark>:<span key={k}>{s.text}</span>)}</div>
          </>:<div className="fc-text">הפסקה הזאת כבר לא בתמליל.</div>}
          {run.mode==='edit'
            ?<div className="fc-btns"><span className="fc-hint">מתקנת בתמליל. כשמסיימים: <kbd>Ctrl+Enter</kbd> להמשך (הסימון יורד), <kbd>Esc</kbd> לחזרה להשמעה.</span>
              <button className="btn btn-primary btn-sm" onClick={afterFix}>סיימתי, הלאה</button></div>
            :<div className="fc-btns">
              <button className="btn btn-primary btn-sm" onClick={()=>act('ok')}>נכון <kbd>{keyName(st,'finalOk')}</kbd></button>
              <button className="btn btn-run btn-sm" onClick={()=>act('fix')}>תקני <kbd>{keyName(st,'finalFix')}</kbd></button>
              <button className="btn btn-ghost btn-sm" onClick={()=>act('skip')}>דלגי <kbd>{keyName(st,'finalSkip')}</kbd></button>
              <button className="btn btn-ghost btn-sm" onClick={replay}>שוב <kbd>{keyName(st,'finalReplay')}</kbd></button>
              <span className="fc-hint">{run.mode==='play'?'מנגן…':'הפסקה נגמרה.'} רווח: עצירה והשמעה.</span>
            </div>}
          <div className="fc-note">בדיקה נוספת בלבד, לא במקום האזנה מלאה להקלטה.</div>
        </>}
      </div>
    );
  }
  return {start,el,active:!!run};
}
