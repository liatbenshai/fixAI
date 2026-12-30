'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {recSummary} from '../lib/recSummary.js';
import {fmtTime} from '../lib/doc.js';

/* סיכום ההקלטה לפני שמתחילים: אורך, דוברים, מי מהרשימה נשמע ומי חסר.
   כל בעיה באה עם פתרון בלחיצה (שמיעת 10 שניות ובחירת מי זה, הוספה לרשימה, סימון כנעדר, העברה לתיקייה).
   מה שאי אפשר לפתור בלחיצה מופיע בנפרד, "דורש החלטה שלך". */
export default function RecSummary({raw,rows,names,prevNames,duration,folders,folderId,absent,audioFile,smartCheck,busy,onGo,onBack,onPick,onAddName,onAbsent,onFolder}){
  const s=recSummary({raw,rows,names,prevNames,duration,folders,folderId,absent});
  const [done,setDone]=useState({});      // issue id -> מה נעשה, כדי שהשורה תישאר ותראה "טופל"
  const [typed,setTyped]=useState({});
  const url=useMemo(()=>audioFile?URL.createObjectURL(audioFile):'',[audioFile]);
  const au=useRef(null),[now,setNow]=useState('');
  useEffect(()=>()=>{if(au.current){au.current.ontimeupdate=null;au.current.pause();}if(url)URL.revokeObjectURL(url);},[url]);
  function play(id,w){
    if(!url||!w)return;
    if(!au.current)au.current=new Audio(url);
    const a=au.current;
    if(now===id){a.pause();setNow('');return;}
    const go=()=>{a.currentTime=w.t;a.ontimeupdate=()=>{if(a.currentTime>=w.e){a.pause();setNow('');}};a.onended=()=>setNow('');
      a.play().then(()=>setNow(id)).catch(()=>setNow(''));};
    if(a.readyState>=1)go();else{a.onloadedmetadata=()=>{a.onloadedmetadata=null;go();};a.load();}
  }
  const mark=(id,t)=>setDone(d=>({...d,[id]:t}));
  const L=(t)=>t.length?t.map(x=>x.name).join(', '):'אין';
  const hasRaw=!!raw.trim();

  const listen=i=>i.sample?(<span className="rs-listen">
    {url?<button className="btn btn-sm" onClick={()=>play(i.id,i.sample)}>{now===i.id?'עצירה':'שמיעת 10 שניות'}</button>:<small className="cnt" style={{color:'#b3261e'}}>כדי לשמוע: חזרה ופתיחת הקלטה בשלב 2. </small>}
    <small className="cnt"> "{i.sample.text}" · ב-{fmtTime(i.sample.t,true)}</small></span>):<small className="cnt">אין זמן בפלט, אז אין קטע להשמעה.</small>;
  const pickName=(i,label)=>(<select value="" onChange={e=>{const v=e.target.value;if(!v)return;onPick(i.orig,v);mark(i.id,`שויך ל-${v}`);}}>
    <option value="">{label}</option>{names.map(c=><option key={c.name} value={c.name.trim()}>{c.name.trim()}</option>)}</select>);
  const row=(i,children)=>(<li key={i.id} className={'rs-issue'+(done[i.id]?' rs-done':'')}>
    <div>{i.text}{done[i.id]&&<b style={{color:'#1e7b3a'}}> ✓ {done[i.id]}</b>}</div>
    {!done[i.id]&&<div className="rs-actions">{children}</div>}</li>);

  function actions(i){
    if(i.kind==='unnamed')return (<>
      {listen(i)}
      {names.length>0&&pickName(i,"מי זה? בחירה מהרשימה")}
      <span className="rs-add"><input type="text" placeholder="או שם חדש להוספה לרשימה" value={typed[i.id]||''} onChange={e=>setTyped(t=>({...t,[i.id]:e.target.value}))}/>
        <button className="btn btn-sm" disabled={!(typed[i.id]||'').trim()} onClick={()=>{const n=typed[i.id].trim();onAddName(i.orig,n,i.gender);mark(i.id,`נוסף לרשימה: ${n}`);}}>הוספה לרשימה</button></span>
      <button className="btn btn-ghost btn-sm" onClick={()=>mark(i.id,'נשאר בלי שם')}>להשאיר בלי שם</button></>);
    if(i.kind==='weak')return (<>
      {listen(i)}
      <button className="btn btn-sm" onClick={()=>{onPick(i.orig,i.name);mark(i.id,'אושר');}}>זה {i.name}, לאשר</button>
      {names.length>1&&pickName(i,"זה מישהו אחר")}</>);
    if(i.kind==='oneLine')return (<>
      {listen(i)}
      {names.length>0&&pickName(i,i.name?'זה בעצם אחר':'מי זה?')}
      <button className="btn btn-ghost btn-sm" onClick={()=>mark(i.id,'נשאר כפי שהוא')}>זה דובר נפרד</button></>);
    if(i.kind==='absent')return (<>
      <button className="btn btn-sm" onClick={()=>{onAbsent(i.name);mark(i.id,'סומן כנעדר');}}>לסמן כנעדר</button>
      {rows.length>0&&<select value="" onChange={e=>{const v=e.target.value;if(!v)return;onPick(v,i.name);mark(i.id,`שויך ל-${v}`);}}>
        <option value="">או: זה אחד מהדוברים בפלט</option>{rows.map(r=><option key={r.orig} value={r.orig}>{r.orig}{r.name?` (כרגע ${r.name})`:''}</option>)}</select>}</>);
    if(i.kind==='folder')return (<button className="btn btn-sm" onClick={()=>{onFolder(i.folder);mark(i.id,`הועבר ל-${i.folderName}`);}}>להעביר לתיקייה "{i.folderName}" ולהשתמש ברשימת הדוברים שלה</button>);
    return null;
  }

  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onBack();}}>
      <div className="ws-modal" dir="rtl" style={{width:'min(680px,96vw)'}}>
        <h3>סיכום לפני שמתחילים</h3>
        <table><tbody>
          <tr><th>אורך ההקלטה</th><td>{duration?fmtTime(duration,true):'לא ידוע'}{s.textLen!=null&&<small className="cnt"> · התמלול מגיע עד {fmtTime(s.textLen,true)}</small>}</td></tr>
          <tr><th>דוברים שזוהו</th><td>{hasRaw?`${s.speakers} (${s.paragraphs} שורות)`:'תמלול מההתחלה, אין פלט'}</td></tr>
          {names.length>0&&<>
            <tr><th>מהרשימה, נשמעו</th><td>{L(s.heard)}</td></tr>
            {hasRaw&&<tr><th>נזכרו בטקסט בלבד</th><td>{L(s.mentioned)}</td></tr>}
            {hasRaw&&<tr><th>חסרים</th><td style={s.missing.length?{color:'#b3261e'}:null}>{L(s.missing)}{s.absentMarked.length>0&&<small className="cnt"> · סומנו כנעדרים: {L(s.absentMarked)}</small>}</td></tr>}</>}
        </tbody></table>
        {smartCheck&&smartCheck.length>0&&<div style={{marginTop:10}}><b>פסקאות שזוהו בלא ודאות ({smartCheck.length})</b>
          <ul className="rs-list">{smartCheck.slice(0,15).map((c,k)=>(<li key={k} className="rs-issue"><div>{c.who}{c.mixed?' (נראה ששניים מדברים)':''}{c.t!=null&&<small className="cnt"> · ב-{fmtTime(c.t,true)}</small>}{c.why&&<small className="cnt"> · {c.why}</small>}</div>
            {c.t!=null&&<div className="rs-actions">{url?<button className="btn btn-sm" onClick={()=>play('sc'+k,{t:c.t,e:c.t+10})}>{now==='sc'+k?'עצירה':'שמיעת 10 שניות'}</button>:<small className="cnt" style={{color:'#b3261e'}}>כדי לשמוע: חזרה ופתיחת הקלטה בשלב 2.</small>}</div>}</li>))}</ul>
          {smartCheck.length>15&&<small className="cnt">עוד {smartCheck.length-15} במסך העבודה.</small>}</div>}
        {s.fixable.length>0&&<div style={{marginTop:10}}><b>אפשר לפתור כאן</b>
          <ul className="rs-list">{s.fixable.map(i=>row(i,actions(i)))}</ul></div>}
        {s.decisions.length>0&&<div style={{marginTop:10}}><b>דורש החלטה שלך</b>
          <p className="hint" style={{margin:'2px 0'}}>את זה אי אפשר להכריע בלחיצה. אפשר לחזור לתיקון, או להמשיך ולבדוק בהמשך.</p>
          <ul className="rs-list">{s.decisions.map(i=><li key={i.id} className="rs-issue">{i.text}</li>)}</ul></div>}
        {hasRaw&&!s.fixable.length&&!s.decisions.length&&<p className="hint">לא נמצא דבר חשוד.</p>}
        <div className="row">
          <button className="btn btn-run" onClick={onGo} disabled={busy}>{busy?'מעבדת...':s.decisions.length?'להמשיך בכל זאת':'להמשיך'}</button>
          <button className="btn btn-ghost" onClick={onBack}>חזרה לתיקון</button>
        </div>
      </div>
    </div>
  );
}
