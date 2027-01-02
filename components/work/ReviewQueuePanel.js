'use client';
import {useEffect,useRef} from 'react';
import {clock} from '../../lib/range.js';
import {REVIEW_KINDS,reviewFilter} from '../../lib/reviewV2/queue.js';
import {LEAD_OPTIONS} from '../../lib/finalCheck.js';
const PAGE=40;
export default function ReviewQueuePanel({run,lead,setLead,filter,setFilter,remaining,setRemaining,page,setPage,select,play,stop,close,onReview,onSkip,onJump,onVerify,canVerify,scan,sourceChoice,setSourceChoice,hasRaw,hasBaseline}){
  const panel=useRef(null);useEffect(()=>{panel.current?.focus();},[]);
  const visible=reviewFilter(run.items||[],filter,run.statuses,remaining),pages=Math.max(1,Math.ceil(visible.length/PAGE));
  const current=visible.find(x=>x.id===run.id)||visible[0],at=visible.findIndex(x=>x.id===current?.id);
  const status=run.statuses||{};
  return <div ref={panel} tabIndex={-1} className="fcheck" role="dialog" aria-label="מרכז בדיקה והאזנה" dir="rtl" style={{width:'min(820px, 94vw)',maxHeight:'85vh',overflowY:'auto'}}>
    <div className="fc-head"><b>מרכז בדיקה והאזנה</b><button className="lnk" onClick={close}>סגירה</button></div>
    <p className="hint">האזנה ובדיקה אינן אימות דובר. פעולה זו אינה משנה נוסח, שיוך או סימונים אוטומטית.</p>
    <div className="row">
      <label>השוואת נוסחים: <select value={sourceChoice} onChange={e=>setSourceChoice(e.target.value)} disabled={run.busy}>
        <option value="none">ללא השוואת נוסחים</option>
        {hasRaw&&<option value="raw">מול התמלול הגולמי</option>}
        {hasBaseline&&<option value="baseline">מול נוסח הבסיס</option>}
      </select></label>
      <button className="btn btn-ghost btn-sm" disabled={run.busy} onClick={scan}>רענון רשימה</button>
    </div>
    {run.busy?<p>מרכזת סימונים וראיות מקומיות...</p>:<>
      {run.source&&<p className="hint">{run.source}. המידע משקף את מצב התמליל בעת הסריקה.</p>}
      {run.error&&<p className="err">{run.error}</p>}
      <div className="row">
        <label>סוג ממצא: <select value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">הכול ({run.items?.length||0})</option>
          {Object.entries(REVIEW_KINDS).map(([k,label])=><option key={k} value={k}>{label}</option>)}
        </select></label>
        <label><input type="checkbox" checked={remaining} onChange={e=>setRemaining(e.target.checked)}/> רק טרם עברתי</label>
      </div>
      <p>{visible.length} פסקאות בסינון · {Object.values(status).filter(x=>x==='reviewed').length} נבדקו במעבר הנוכחי · {Object.values(status).filter(x=>x==='skipped').length} נדלגו</p>
      {current&&<>
        <div className="fc-head"><b>{current.speaker||'ללא תווית דובר'}</b><span>{current.t==null?'ללא זמן':clock(current.t)}{current.estimated?' · זמן משוער':''}{current.verified?' · ✔ דובר מאומת':''}</span></div>
        <div className="fc-text">{current.text}</div>
        {current.reasons.map((r,i)=><div key={i} style={{padding:'5px 0',borderBottom:'1px solid #ddd'}}>
          <b>{r.label}</b>{r.detail&&<div style={{whiteSpace:'pre-wrap'}}>{r.detail}</div>}
        </div>)}
        <div className="fc-btns" style={{flexWrap:'wrap'}}>
          <button className="btn btn-primary btn-sm" disabled={current.t==null} onClick={()=>run.playing?stop():play(current)}>{run.playing?'⏸ עצירה':'▶ האזנה'}</button>
          <label>לפני הפסקה: <select value={lead} onChange={e=>setLead(+e.target.value)}>{LEAD_OPTIONS.map(v=><option key={v} value={v}>{v} שנ׳</option>)}</select></label>
          <button className="btn btn-ghost btn-sm" onClick={()=>onReview(current)}>עברתי על הפסקה</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>onSkip(current)}>דלגי</button>
          <button className="btn btn-ghost btn-sm" disabled={!current.p} onClick={()=>onJump(current)}>מעבר לעריכה</button>
          {canVerify(current)&&<button className="btn btn-run btn-sm" onClick={()=>onVerify(current)}>אימות מפורש של {current.speaker} ✔</button>}
        </div>
        <div className="row">
          <button className="btn btn-ghost btn-sm" disabled={at<=0} onClick={()=>select(visible[at-1])}>הקודמת</button>
          <span>{at+1} מתוך {visible.length}</span>
          <button className="btn btn-ghost btn-sm" disabled={at>=visible.length-1} onClick={()=>select(visible[at+1])}>הבאה</button>
        </div>
      </>}
      {!current&&<p>אין פסקאות בסינון הנוכחי.</p>}
      {!!visible.length&&<details>
        <summary>רשימת הפסקאות לפי סדר ההקלטה</summary>
        <div style={{maxHeight:220,overflow:'auto'}}>
          {visible.slice(Math.min(page,pages-1)*PAGE,(Math.min(page,pages-1)+1)*PAGE).map(x=><button type="button" className="btn btn-ghost btn-sm" key={x.id} style={{display:'block',width:'100%',textAlign:'start',fontWeight:x.id===current?.id?'bold':'normal'}} onClick={()=>select(x)}>
            {x.t==null?'ללא זמן':clock(x.t)} · {x.speaker||'ללא דובר'} · {x.reasons.length} סיבות {status[x.id]==='reviewed'?'· נבדקה':status[x.id]==='skipped'?'· דולגה':''}
          </button>)}
        </div>
        {pages>1&&<div className="row"><button className="btn btn-ghost btn-sm" disabled={page===0} onClick={()=>setPage(Math.max(0,page-1))}>עמוד קודם</button><span>{Math.min(page+1,pages)} / {pages}</span><button className="btn btn-ghost btn-sm" disabled={page>=pages-1} onClick={()=>setPage(Math.min(pages-1,page+1))}>עמוד הבא</button></div>}
      </details>}
      <p className="hint">״עברתי על הפסקה״ ו״דלגי״ מנהלים רק את סבב הבדיקה הנוכחי. ההכרעה במילים ובשיוך הדובר נשמרת דרך פעולות העריכה והאימות הקיימות.</p>
    </>}
  </div>;
}
