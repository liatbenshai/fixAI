'use client';
// חלון "זיהוי לפי קול": הסבר, התקדמות, ורשימת הצעות שמאשרים אחת אחת. שום דבר לא משתנה בלי אישור.
import {useState,useRef,useEffect} from 'react';
import {clock} from '../../lib/range.js';
import VoiceEvidenceReview from './VoiceEvidenceReview.js';
import {VoiceMemorySettings,VoiceMemoryEnrollment} from './VoiceMemoryControls.js';
import {loadHandle} from '../../lib/audio.js';
import {sameFileMark,fileMark} from '../../lib/speakerV2/memorySamples.js';
const MAX_WIN=2400;
const LISTEN=10;      // שניות האזנה לכל שורה   // עד 40 דקות בבדיקה אחת

export default function VoiceIdRun({vid,file,onRun,onApply,onApplyCuts,onClose,onBeforePlay,onJump,onJumpReview,onRemember,onForget,onForgetStale}){
  // האזנה לשורה: נגן נפרד מהקובץ הפתוח, 10 שניות מזמן הפסקה. לחיצה נוספת עוצרת.
  const au=useRef(null),url=useRef(null),stopT=useRef(null),audioFile=useRef(null),playToken=useRef(0);
  const [playing,setPlaying]=useState(-1);
  const [playError,setPlayError]=useState(''),[useMemory,setUseMemory]=useState(false);
  const stop=()=>{playToken.current++;clearTimeout(stopT.current);if(au.current)au.current.pause();setPlaying(-1);};
  useEffect(()=>()=>{playToken.current++;clearTimeout(stopT.current);if(au.current)au.current.pause();if(url.current)URL.revokeObjectURL(url.current);au.current=null;url.current=null;audioFile.current=null;},[file]);
  function listen(k,t,end=t+LISTEN,sourceFile=file){
    if(playing===k){stop();return;}
    if(!sourceFile||(vid.source&&vid.source.file!==file))return;
    stop();setPlayError('');const token=playToken.current;onBeforePlay&&onBeforePlay();
    if(audioFile.current!==sourceFile){if(url.current)URL.revokeObjectURL(url.current);au.current=null;url.current=null;audioFile.current=sourceFile;}
    if(!au.current){url.current=URL.createObjectURL(sourceFile);au.current=new Audio(url.current);au.current.onended=()=>setPlaying(-1);au.current.onerror=()=>{setPlaying(-1);setPlayError('לא ניתן לנגן את דגימת השמע בדפדפן.');};}
    const a=au.current,go=()=>{
      if(token!==playToken.current)return;
      a.currentTime=Math.max(0,t);
      a.play().then(()=>{if(token!==playToken.current)return;setPlaying(k);stopT.current=setTimeout(stop,Math.max(0,end-t)*1000);}).catch(()=>{if(token===playToken.current){setPlaying(-1);setPlayError('לא ניתן לנגן את דגימת השמע.');}});
    };
    a.readyState>=1?go():a.addEventListener('loadedmetadata',go,{once:true});
  }
  async function listenHistory(k,ref){
    if(playing===k){stop();return;}
    stop();setPlayError('');const token=playToken.current;
    try{
      if(sameFileMark(ref.file,fileMark(file))){listen(k,ref.a,ref.b);return;}
      const handle=await loadHandle(ref.workId);
      if(token!==playToken.current)return;
      if(!handle||await handle.queryPermission({mode:'read'})!=='granted')throw new Error('יש לפתוח את ההקלטה בעבודת המקור כדי לשמוע את הדגימה.');
      const f=await handle.getFile();
      if(token!==playToken.current)return;
      if(!sameFileMark(ref.file,fileMark(f)))throw new Error('קובץ המקור אינו תואם לדגימה שנשמרה. לא תושמע הקלטה אחרת.');
      listen(k,ref.a,ref.b,f);
    }catch(e){if(token===playToken.current)setPlayError(e.message||'לא ניתן לפתוח את דגימת המקור.');}
  }
  const [sel,setSel]=useState(new Set());
  const toggle=k=>setSel(x=>{const y=new Set(x);y.has(k)?y.delete(k):y.add(k);return y;});
  const [fm,setFm]=useState(Math.floor((vid.from||0)/60)),[tm,setTm]=useState(vid.to>=1e9?'':Math.ceil((vid.to||0)/60));
  const from=Math.max(0,(+fm||0)*60),to=tm===''?1e9:Math.max(from,(+tm||0)*60);
  const inWin=(vid.plan||[]).filter(x=>x.a>=from&&x.b<=to);
  const ver=Object.create(null);inWin.forEach(x=>{const l=vid.lines[x.i];if(l.ver)ver[l.speaker]=(ver[l.speaker]||0)+1;});
  const v2Win=(vid.v2Plan||[]).filter(x=>x.a>=from&&x.b<=to);
  const overlapCount=vid.phase==='ask'?(vid.lines||[]).filter(l=>l.overlap&&Number.isFinite(l.t)&&l.t>=from&&l.t<to).length:0;
  const v2Verified=v2Win.some(x=>vid.lines[x.i].ver===true);
  const names=Object.keys(ver),tooLong=vid.big&&(to-from>MAX_WIN||to>=1e9);
  return (
    <div className={"ws-modal-bg"+(vid.phase==='done'?' vid-done':'')} onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" tabIndex={-1} onKeyDown={e=>{if(e.key==='Escape')onClose();}}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>זיהוי דוברים לפי קול</h3>
        {vid.phase==='ask'&&<>
          {!file&&<p className="hint">אין הקלטה פתוחה. אפשר לנהל את הזיכרון בלבד.</p>}
          <p className="hint">המערכת לוקחת את הפסקאות המאומתות ✔ של כל דובר כדוגמה לקול שלו, ובודקת בשאר ההקלטה אם הקול בפסקה דומה יותר לדובר אחר. רק הצעות: את מאשרת כל אחת. פסקאות קצרות מאוד (פחות מכ-3 שניות) לא נבדקות, כי שם הקול לא מספיק לזיהוי.</p>
          <p>פסקאות מאומתות לפי דובר: {names.length?names.map(n=><b key={n} style={{marginInlineEnd:10}}>{n} ({ver[n]})</b>):'אין עדיין בטווח הזה.'}</p>
          {names.length<2&&<p className="hint">לזיהוי הרגיל צריך פסקאות מאומתות ✔ של שני דוברים לפחות, באורך שלוש שניות לפחות (סימון: ⋯ של הדובר, "אימות").</p>}
          <div className="row"><b>טווח לבדיקה, בדקות מתחילת ההקלטה:</b>
            מדקה <input type="number" min="0" value={fm} onChange={e=>setFm(e.target.value)} style={{width:70}}/>
            עד דקה <input type="number" min="0" value={tm} placeholder="הסוף" onChange={e=>setTm(e.target.value)} style={{width:70}}/></div>
          {vid.big&&<p className="hint">ההקלטה גדולה, ולכן בודקים טווח של עד 40 דקות בכל פעם. הפסקאות המאומתות ✔ צריכות להיות בתוך הטווח.</p>}
          {tooLong&&<p className="hint">הטווח ארוך מ-40 דקות. מקצרים אותו.</p>}
          <div className="row"><button className="btn btn-primary" disabled={!file||names.length<2||tooLong||!inWin.length} onClick={()=>onRun(from,to)}>לבדוק {inWin.length} פסקאות (רגיל)</button></div>
          <p className="hint">בזיהוי המשודרג (ניסיוני) רואים את הקול, רמזים מתוכן מפורש ודף מקליט שמור, כולל סתירות. אין שינוי ללא אישורך. נדרשת דגימה מאומתת בטווח או בחירה להשתמש בזיכרון מקומי מתאים.</p>
          {!!overlapCount&&<div className="row">
            <span className="hint">{overlapCount} פסקאות מסומנות או צמודות לסימון חפיפה; אינן דגימות לזיהוי קול משודרג.</span>
            <button className="btn btn-ghost" onClick={()=>onRun(from,to,'v2-overlap')}>סקירת חפיפות מסומנות (ללא קריאת API)</button>
          </div>}
          <div className="row"><button className="btn btn-ghost" disabled={!file||tooLong||to<=from} onClick={()=>onRun(from,to,'v2-gender')}>בדיקת קול וזכר/נקבה — מקומית, ללא API</button></div>
          <VoiceMemorySettings vid={vid} useMemory={useMemory} setUseMemory={setUseMemory} onForget={onForget}/>
          <div className="row"><button className="btn btn-ghost" disabled={!file||(!v2Verified&&!(useMemory&&vid.memory?.usable))||tooLong||!v2Win.length||!!vid.memoryLoading} onClick={()=>onRun(from,to,'v2',useMemory)}>זיהוי קולי משודרג — {v2Win.length} מקטעים</button></div>
        </>}
        {vid.phase==='run'&&<p className="hint">{vid.msg}… {Math.round((vid.p||0)*100)}%</p>}
        {vid.phase==='err'&&<p style={{color:'var(--danger,#b00020)'}}>{vid.msg}</p>}
        {vid.phase==='done'&&<>
          <p><b>{vid.done.length} פסקאות הועברו.</b> הן מסומנות בירוק בתמליל עד לסגירת החלון. ביטול: בכרטיס הדוברים.{vid.skipped.length>0&&` ${vid.skipped.length} לא הועברו כי הפסקאות השתנו בינתיים.`}</p>
          <div className="fsr-list">{vid.done.map((x,k)=>(
            <div key={k} className="fsr-row on">
              <button type="button" className="btn btn-ghost btn-sm" onClick={()=>onJump(x.p)}>הצג בתמליל</button>
              <b>{clock(x.t)}</b><span><s>{x.from}</s> ← <b>{x.to}</b> · {x.text}</span></div>))}</div>
          <div className="row" style={{marginTop:6}}><button className="btn btn-primary btn-sm" onClick={onClose}>סגירה והסרת הסימון</button></div>
        </>}
        {vid.phase==='res'&&<>
          {playError&&<p style={{color:'var(--danger,#b00020)'}}>{playError}</p>}
          {!vid.ok?<p>{vid.why}</p>:<>
            {vid.genderOnly&&<p className="hint">בדיקה מקומית: {vid.pitchCount} מקטעים עם מדידת תדר תקפה. לא נשלח שמע לשירות ולא בוצע תמלול מחדש. אין שינוי אוטומטי.</p>}
            {vid.mode==='v2'&&vid.overlapOnly&&<p className="hint">סקירת סימוני חפיפה בתמליל בלבד — ללא ניתוח קולי או שליחת שמע לשרת.</p>}
            {vid.mode==='v2'&&!vid.overlapOnly&&!vid.genderOnly&&<>
              <p className="hint">בדיקה ניסיונית משולבת · {vid.profileCount} פרופילי קול תקפים בטווח. הספים עדיין לא כוילו על עבודות אמיתיות. אישור הצעה אינו אימות דובר.</p>
              {!vid.profileCount&&<p className="hint">אין פרופיל קול מאומת תקף בטווח; לא יוצעו שיוכים על סמך קול.</p>}
              {vid.conflicts.map((c,i)=><div key={c.name} className="fsr-row">
                <span>דגימות מאומתות סותרות אצל <b>{c.name}</b>. לא הוצעו שיוכים על סמך קול עד לבירור האימותים.</span>
                {c.items.map((it,j)=><button key={it.i} type="button" className="btn btn-ghost btn-sm" onClick={()=>listen('conf'+i+'-'+j,it.a,it.b)}>{playing==='conf'+i+'-'+j?'⏹':'▶'} {clock(it.a)}</button>)}
              </div>)}
            </>}
            {vid.mode==='v2'&&!vid.overlapOnly&&!vid.genderOnly&&<>
              {vid.memoryReport&&<p className="hint">זיכרון קולי: {vid.memoryReport.profileCount} פרופילים זמינים. {!vid.memoryReport.versionKnown&&'גרסת המודל אינה מזוהה על ידי השרת; הזיכרון מוצג כרמז בלבד.'} {vid.memoryStale>0&&`${vid.memoryStale} דגימות מהעבודה הנוכחית לא תואמות עוד לאימותים ולכן הוחרגו.`}</p>}
              {!!vid.memoryStale&&<button className="btn btn-ghost btn-sm" disabled={vid.memorySaving} onClick={onForgetStale}>למחוק מהזיכרון {vid.memoryStale} דגימות שאינן תואמות לאימותים</button>}
              {vid.memoryReport?.conflicts.map(c=><p key={c.name} className="hint">דגימות זיכרון סותרות אצל {c.person} — לא נעשה בהן שימוש. אפשר למחוק דגימות בניהול הזיכרון.</p>)}
              {vid.memorySaveMessage&&<p className="hint">{vid.memorySaveMessage}</p>}
              <VoiceMemoryEnrollment vid={vid} playing={playing} listen={listen} onRemember={onRemember}/>
            </>}
            {vid.mode==='v2'?<VoiceEvidenceReview review={vid.review} hasSheet={vid.hasSheet} file={file} playing={playing} listen={listen} listenHistory={listenHistory} onJumpReview={i=>{stop();onJumpReview(i);}} disabled={!!vid.memorySaving} onApply={r=>{stop();onApply(r);}} onApplyCuts={r=>{stop();onApplyCuts(r);}}/>:<>
            <p className="hint">{vid.same} פסקאות מתאימות לקול של הדובר המסומן ✓. {vid.unsure} לא ברורות או קצרות ונשארו כמו שהן. {vid.skipped>0&&`${vid.skipped} לא נבדקו או לא התקבלה עבורן דגימה תקפה. `}{vid.diff.length?`${vid.diff.length} הצעות לבדיקה:`:'אין הצעות שינוי.'}</p>
            <div className="fsr-list">{vid.diff.map((d,k)=>(
              <label key={k} className={'fsr-row'+(sel.has(k)?' on':'')}>
                <input type="checkbox" checked={sel.has(k)} onChange={()=>toggle(k)}/>
                {file&&<button type="button" className="btn btn-ghost btn-sm" title={d.clip?'האזנה למקטע הקול שנבדק':`האזנה ל-${LISTEN} שניות מהפסקה`} onClick={e=>{e.preventDefault();listen(k,d.clip?.a??d.t,d.clip?.b??d.t+LISTEN);}}>{playing===k?'⏹':'▶'}</button>}
                <b>{clock(d.t)}</b><span><s>{d.speaker}</s> ← <b>{d.best}</b> · {d.text}
                {d.referenceKind==='cluster'&&<span className="hint"> · קבוצה זמנית ({d.groupSize} מקטעים)</span>}</span>
                {file&&d.reference&&<button type="button" className="btn btn-ghost btn-sm" onClick={e=>{e.preventDefault();listen('ref'+k,d.reference.a,d.reference.b);}}>{playing==='ref'+k?'⏹':'▶'} {d.referenceKind==='verified'?'קול מאומת':'מקטע מהקבוצה'} {clock(d.reference.a)}</button>}
              </label>))}</div>
            {vid.diff.length>0&&<div className="row" style={{marginTop:6}}>
              <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set(vid.diff.map((_,k)=>k)))}>סימון הכול</button>
              <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set())}>ניקוי</button>
              <button className="btn btn-primary btn-sm" disabled={!sel.size} onClick={()=>{stop();onApply([...sel].sort((a,b)=>a-b));}}>להעביר {sel.size} פסקאות</button></div>}
            </>}
          </>}
        </>}
      </div>
    </div>
  );
}
