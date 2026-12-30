'use client';
// חלון "זיהוי לפי קול": הסבר, התקדמות, ורשימת הצעות שמאשרים אחת אחת. שום דבר לא משתנה בלי אישור.
import {useState,useRef,useEffect} from 'react';
import {clock} from '../../lib/range.js';
const MAX_WIN=2400;
const LISTEN=10;      // שניות האזנה לכל שורה   // עד 40 דקות בבדיקה אחת

export default function VoiceIdRun({vid,file,onRun,onApply,onClose,onBeforePlay,onJump}){
  // האזנה לשורה: נגן נפרד מהקובץ הפתוח, 10 שניות מזמן הפסקה. לחיצה נוספת עוצרת.
  const au=useRef(null),url=useRef(null),stopT=useRef(null);
  const [playing,setPlaying]=useState(-1);
  const stop=()=>{clearTimeout(stopT.current);if(au.current)au.current.pause();setPlaying(-1);};
  useEffect(()=>()=>{clearTimeout(stopT.current);if(au.current)au.current.pause();if(url.current)URL.revokeObjectURL(url.current);},[]);
  function listen(k,t){
    if(playing===k){stop();return;}
    if(!file)return;
    stop();onBeforePlay&&onBeforePlay();
    if(!au.current){url.current=URL.createObjectURL(file);au.current=new Audio(url.current);au.current.onended=()=>setPlaying(-1);}
    const a=au.current,go=()=>{a.currentTime=Math.max(0,t);a.play().then(()=>{setPlaying(k);stopT.current=setTimeout(stop,LISTEN*1000);}).catch(()=>setPlaying(-1));};
    a.readyState>=1?go():a.addEventListener('loadedmetadata',go,{once:true});
  }
  const [sel,setSel]=useState(new Set());
  const toggle=k=>setSel(x=>{const y=new Set(x);y.has(k)?y.delete(k):y.add(k);return y;});
  const [fm,setFm]=useState(Math.floor((vid.from||0)/60)),[tm,setTm]=useState(vid.to>=1e9?'':Math.ceil((vid.to||0)/60));
  const from=Math.max(0,(+fm||0)*60),to=tm===''?1e9:Math.max(from,(+tm||0)*60);
  const inWin=(vid.plan||[]).filter(x=>x.a>=from&&x.b<=to);
  const ver={};inWin.forEach(x=>{const l=vid.lines[x.i];if(l.ver)ver[l.speaker]=(ver[l.speaker]||0)+1;});
  const names=Object.keys(ver),tooLong=vid.big&&(to-from>MAX_WIN||to>=1e9);
  return (
    <div className={"ws-modal-bg"+(vid.phase==='done'?' vid-done':'')} onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" tabIndex={-1} onKeyDown={e=>{if(e.key==='Escape')onClose();}}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>זיהוי דוברים לפי קול</h3>
        {vid.phase==='ask'&&<>
          <p className="hint">המערכת לוקחת את הפסקאות המאומתות ✔ של כל דובר כדוגמה לקול שלו, ובודקת בשאר ההקלטה אם הקול בפסקה דומה יותר לדובר אחר. רק הצעות: את מאשרת כל אחת. פסקאות קצרות מאוד (פחות מכ-3 שניות) לא נבדקות, כי שם הקול לא מספיק לזיהוי.</p>
          <p>פסקאות מאומתות לפי דובר: {names.length?names.map(n=><b key={n} style={{marginInlineEnd:10}}>{n} ({ver[n]})</b>):'אין עדיין בטווח הזה.'}</p>
          {names.length<2&&<p className="hint">צריך פסקאות מאומתות ✔ של שני דוברים לפחות, באורך שלוש שניות לפחות (סימון: ⋯ של הדובר, "אימות").</p>}
          <div className="row"><b>טווח לבדיקה, בדקות מתחילת ההקלטה:</b>
            מדקה <input type="number" min="0" value={fm} onChange={e=>setFm(e.target.value)} style={{width:70}}/>
            עד דקה <input type="number" min="0" value={tm} placeholder="הסוף" onChange={e=>setTm(e.target.value)} style={{width:70}}/></div>
          {vid.big&&<p className="hint">ההקלטה גדולה, ולכן בודקים טווח של עד 40 דקות בכל פעם. הפסקאות המאומתות ✔ צריכות להיות בתוך הטווח.</p>}
          {tooLong&&<p className="hint">הטווח ארוך מ-40 דקות. מקצרים אותו.</p>}
          <div className="row"><button className="btn btn-primary" disabled={names.length<2||tooLong||!inWin.length} onClick={()=>onRun(from,to)}>לבדוק {inWin.length} פסקאות</button></div>
        </>}
        {vid.phase==='run'&&<p className="hint">{vid.msg}… {Math.round((vid.p||0)*100)}%</p>}
        {vid.phase==='err'&&<p style={{color:'var(--danger,#b00020)'}}>{vid.msg}</p>}
        {vid.phase==='done'&&<>
          <p><b>{vid.done.length} פסקאות הועברו.</b> הן מסומנות בירוק בתמליל עד לסגירת החלון. ביטול: בכרטיס הדוברים.{vid.skipped.length>0&&` ${vid.skipped.length} לא הועברו כי הדובר שלהן כבר שונה בינתיים.`}</p>
          <div className="fsr-list">{vid.done.map((x,k)=>(
            <div key={k} className="fsr-row on">
              <button type="button" className="btn btn-ghost btn-sm" onClick={()=>onJump(x.p)}>הצג בתמליל</button>
              <b>{clock(x.t)}</b><span><s>{x.from}</s> ← <b>{x.to}</b> · {x.text}</span></div>))}</div>
          <div className="row" style={{marginTop:6}}><button className="btn btn-primary btn-sm" onClick={onClose}>סגירה והסרת הסימון</button></div>
        </>}
        {vid.phase==='res'&&<>
          {!vid.ok?<p>{vid.why}</p>:<>
            <p className="hint">{vid.same} פסקאות מתאימות לקול של הדובר המסומן ✓. {vid.unsure} לא ברורות או קצרות ונשארו כמו שהן. {vid.skipped>0&&`${vid.skipped} קצרות מדי ולא נבדקו. `}{vid.diff.length?`${vid.diff.length} הצעות לבדיקה:`:'אין הצעות שינוי.'}</p>
            <div className="fsr-list">{vid.diff.map((d,k)=>(
              <label key={k} className={'fsr-row'+(sel.has(k)?' on':'')}>
                <input type="checkbox" checked={sel.has(k)} onChange={()=>toggle(k)}/>
                {file&&<button type="button" className="btn btn-ghost btn-sm" title={`האזנה ל-${LISTEN} שניות מהפסקה`} onClick={e=>{e.preventDefault();listen(k,d.t);}}>{playing===k?'⏹':'▶'}</button>}
                <b>{clock(d.t)}</b><span><s>{d.speaker}</s> ← <b>{d.best}</b> · {d.text}</span></label>))}</div>
            {vid.diff.length>0&&<div className="row" style={{marginTop:6}}>
              <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set(vid.diff.map((_,k)=>k)))}>סימון הכול</button>
              <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set())}>ניקוי</button>
              <button className="btn btn-primary btn-sm" disabled={!sel.size} onClick={()=>onApply([...sel].sort((a,b)=>a-b))}>להעביר {sel.size} פסקאות</button></div>}
          </>}
        </>}
      </div>
    </div>
  );
}
