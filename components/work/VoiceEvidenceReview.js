'use client';
import {useState} from 'react';
import {clock} from '../../lib/range.js';
import TurnEvidence from './TurnEvidence.js';
import OverlapEvidence from './OverlapEvidence.js';
import CutEvidence from './CutEvidence.js';
import GenderEvidence from './GenderEvidence.js';

// בחירה נפרדת לכל פסקה. גם המלצה מסומנת אינה מאושרת מראש.
export default function VoiceEvidenceReview({review,hasSheet,file,playing,listen,listenHistory,onJumpReview,disabled,onApply,onApplyCuts}){
  const [choice,setChoice]=useState({});
  const [selected,setSelected]=useState({});
  const [cuts,setCuts]=useState({});
  const cutRequests=review.filter(r=>r.cut&&cuts[r.i]).map(r=>r.i);
  const value=r=>choice[r.i]??r.preferred??'';
  const requests=review.filter(r=>selected[r.i]&&!r.verified&&r.options.includes(value(r))).map(r=>({i:r.i,target:value(r)}));
  const play=(id,clip,label)=>file&&clip&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>listen(id,clip.a,clip.b)}>{playing===id?'⏹':'▶'} {label}</button>;
  return <>
    <p className="hint">{hasSheet?'נבדק דף המקליט השמור בעבודה.':'אין דף מקליט שמור בעבודה זו.'} ראיות תוכן: הזדהות והצגת תפקיד מפורשות, ורמזים נפרדים מסדר השיחה. סתירה אינה אימות או שינוי.</p>
    <p><b>{review.length} פסקאות לבדיקה</b></p>
    {!review.length&&<p className="hint">לא נמצאו הצעות או סתירות לפי הראיות הזמינות.</p>}
    <div className="fsr-list">
      {review.map(r=><div key={r.i} className={'fsr-row'+(selected[r.i]?' on':'')} style={{display:'block',padding:8}}>
        <div className="row">
          <b>{clock(r.t)} · {r.speaker}</b>
          {r.verified&&<b>✔ אימות שלך — שיוך הדובר לא ניתן לשינוי כאן</b>}
          {r.conflict&&<b style={{color:'var(--danger,#b00020)'}}>ראיות סותרות או לא חד-משמעיות</b>}
          {r.ambiguous&&<b>קולות דומים — נדרשת הכרעה</b>}
          {play('p'+r.i,r.clip,'המקטע שנבדק')}
          {!r.clip&&file&&Number.isFinite(r.t)&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>listen('p'+r.i,r.t)}>▶ האזנה מהפסקה</button>}
        </div>
        <p style={{margin:'4px 0'}}>{r.text.slice(0,200)}</p>
        <OverlapEvidence overlap={r.overlap}/>
        <GenderEvidence evidence={r.gender} audio={r.genderAudio} index={r.i} file={file} playing={playing} listen={listen} onJump={onJumpReview}/>
        <CutEvidence cut={r.cut} file={file} playing={playing} listen={listen} selected={!!cuts[r.i]}
          onSelect={checked=>setCuts(x=>({...x,[r.i]:checked}))}/>
        {r.context.some(Boolean)&&<details style={{margin:'4px 0'}}>
          <summary>הקשר בתמליל (השמות כפי שהם כרגע)</summary>
          {r.context[0]&&<p>לפני · {r.context[0].speaker}: {r.context[0].text}</p>}
          {r.context[1]&&<p>אחרי · {r.context[1].speaker}: {r.context[1].text}</p>}
        </details>}
        {r.weakVoiceConflict&&<p className="hint">התוכן או דף המקליט אינם תואמים את הקול המוביל, אך ההתאמה הקולית אינה מכרעת.</p>}
        {r.clip?.quality?.usable===false&&<p className="hint">{r.clip.quality.reason} — אין הצעת זיהוי לפי קול זה.</p>}
        {r.voices.length>0?<div><b>ראיות קוליות</b>{r.voices.map((v,k)=><div key={v.name} className="row">
          <span>{v.name} · דמיון {v.score.toFixed(2)}{r.strongVoice===v.name?' · התאמה חזקה':''}</span>
          {play('v'+r.i+'-'+k,v.reference,'דגימה מאומתת')}
        </div>)}</div>:<p className="hint">{r.verified?'האימות שסימנת נשמר.':'אין השוואת קול תקפה לפסקה זו.'}</p>}
        {!!r.history?.length&&<div>
          <b>היכרות קודמת עם קול (לא אימות נוכחי)</b>
          {r.historyConflict&&<p className="hint">זיכרון הקול אינו תואם לכל הראיות האחרות.</p>}
          {r.history.map((h,k)=><div className="row" key={h.name}>
            <span>{h.name} · דמיון {h.score.toFixed(2)} · {h.count} דגימות מ-{h.recordings} הקלטות{r.memoryPreferred===h.name?' · הצעת זיכרון':''}</span>
            <span className="hint">{h.reference.workTitle||'עבודת המקור'} · {clock(h.reference.a)}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={()=>listenHistory('h'+r.i+'-'+k,h.reference)}>{playing==='h'+r.i+'-'+k?'⏹':'▶'} דגימה מהזיכרון</button>
          </div>)}
        </div>}
        {r.cluster&&<div className="row"><span>{r.cluster.name} · קבוצה זמנית של {r.cluster.size} מקטעים</span>{play('c'+r.i,r.cluster.reference,'מקטע מהקבוצה')}</div>}
        {r.external.map((e,j)=><div key={j}>
          <b>{e.source==='sheet'?'דף מקליט, שורה '+e.row:'תוכן הדברים'}:</b> {e.name||e.observed}
          {!e.name&&' (לא ניתן למפות לאדם יחיד)'} · {e.reason}{e.recorderUnsure?' · המקליט סימן ספק':''} · ״{e.text}״
        </div>)}
        <TurnEvidence turns={r.turns} index={r.i} file={file} playing={playing} listen={listen}/>
        {!r.external.some(e=>e.source==='content')&&<p className="hint">לא נמצאה הזדהות מפורשת בתוכן.</p>}
        {hasSheet&&!r.external.some(e=>e.source==='sheet')&&<p className="hint">לא נמצאה התאמה ייחודית לדף המקליט.</p>}
        {!r.verified&&r.options.length>0?<div className="row">
          <label>העברה לפי בחירתך: <select value={value(r)} onChange={e=>{setChoice(x=>({...x,[r.i]:e.target.value}));setSelected(x=>({...x,[r.i]:false}));}}>
            <option value="">לא לשנות</option>
            {r.options.map(n=><option key={n} value={n}>{n}{n===r.preferred?' (הצעת המערכת)':''}</option>)}
          </select></label>
          <label><input type="checkbox" checked={!!selected[r.i]} disabled={!value(r)} onChange={e=>setSelected(x=>({...x,[r.i]:e.target.checked}))}/> אישור שינוי הפסקה</label>
        </div>:<p className="hint">לא יבוצע שינוי שיוך דובר בפסקה זו.</p>}
        {r.strongVoice===r.speaker&&r.conflict&&<p className="hint">העדיפות הקולית תומכת בשיוך הנוכחי; אפשר לבחור אחרת לאחר בדיקה.</p>}
      </div>)}
    </div>
    {!!review.length&&<div className="row" style={{marginTop:6}}>
      <button className="btn btn-ghost btn-sm" onClick={()=>{setSelected({});setCuts({});}}>ניקוי אישורים</button>
      <button className="btn btn-primary btn-sm" disabled={disabled||!requests.length} onClick={()=>onApply(requests)}>להחיל {requests.length} שינויי דוברים שאושרו</button>
      {!!review.some(r=>r.cut)&&<button className="btn btn-primary btn-sm" disabled={disabled||!cutRequests.length} onClick={()=>onApplyCuts(cutRequests)}>להחיל {cutRequests.length} השלמות שאושרו (בלבד)</button>}
    </div>}
  </>;
}
