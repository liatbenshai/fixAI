'use client';
// "כמה הזיהוי צדק": מודד על עבודות שסיימת, איפה הוא טועה (שורות קצרות, חילוף דוברים). קריאה בלבד, לא משנה כלום.
import {useState} from 'react';
import {listJobsForAccuracy,listWorksForAccuracy,listWorks,getWork} from '../lib/db.js';
import {dryRunInfo,dryRunWork,loadDry,parasOfWork,saveSheet,loadSheet} from '../lib/dryRun.js';
import {sheetReport,peopleOf,speakerLines} from '../lib/smartSpeakers.js';
import {diagnose,exportErrors,orderSim} from '../lib/spDiagnose.js';
import {RecorderSheetInput} from './SpeakerExtras.js';
import {readParas} from '../lib/doc.js';
import {measureAccuracy,measureSnaps,BUCKETS} from '../lib/speakerAccuracy.js';

const pct=(o)=>o.n?Math.round(100*o.ok/o.n)+'% ('+o.ok+' מתוך '+o.n+')':'אין נתונים';

export default function AccuracyCard({settings}){
  const [dw,setDw]=useState(null);const [dsel,setDsel]=useState('');const [dbusy,setDbusy]=useState('');const [dr,setDr]=useState(null);const [dsheet,setDsheet]=useState(null);const [dwork,setDwork]=useState(null);const [derr,setDerr]=useState('');
  const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [r,setR]=useState(null);
  async function run(){
    setErr('');setR(null);setBusy(true);
    try{const [jobs,works]=await Promise.all([listJobsForAccuracy(40),listWorksForAccuracy(30)]);await new Promise(x=>setTimeout(x,30));
      const ws=works.map(w=>{const d=document.createElement('div');d.innerHTML=w.html;return {name:w.name,snap:w.meta.spSnap,paras:readParas(d),status:w.status};});
      const base=measureAccuracy(jobs);
      // עבודות עם תמונת מצב (גם בלי סיום) נמדדות מול הזיהוי החכם עצמו
      const snapOnly=measureSnaps(ws);
      setR(snapOnly.total?{...snapOnly,seen:base.seen+snapOnly.seen,fromJobs:base.total}:base.total?base:{...base,noSnap:!ws.length});}
    catch(e){setErr(e.message);}
    setBusy(false);
  }
  async function loadWorks(){
    setDerr('');
    try{const l=await listWorks();setDw(l);}catch(e){setDerr(e.message);}
  }
  async function dry(){
    setDerr('');setDr(null);if(!dsel)return;setDbusy('טוענת...');
    try{
      const w=dwork&&dwork.id===dsel?dwork:await getWork(dsel);const info=dryRunInfo(w);
      if(info.missing.length){setDerr('אי אפשר לבדוק את העבודה הזו. חסר: '+info.missing.join('; ')+'.');setDbusy('');return;}
      setDr(await dryRunWork(w,settings||{},(d,t)=>setDbusy(t>1?`מזהה על עותק... חלק ${Math.min(d+1,t)} מתוך ${t}`:'מזהה על עותק...'),dsheet));
    }catch(e){setDerr(e.message);}
    setDbusy('');
  }
  const [dg,setDg]=useState(null);
  async function diag(){
    setDerr('');setDg(null);
    try{
      const w=dwork&&dwork.id===dsel?dwork:await getWork(dsel);
      const sv=loadDry(dsel);
      if(!sv){setDerr('אין תוצאה שמורה של בדיקה לעבודה הזו בדפדפן הזה. צריך להריץ "בדיקה" פעם אחת (התוצאה נשמרת, ואחר כך האבחון חינם).');return;}
      let si=null;
      try{const sh=dsheet||(w.meta&&w.meta.recSheet)||null;if(sh&&w.raw){si=sheetReport(speakerLines(w.raw),peopleOf((w.meta&&w.meta.client)||[],sh),sh).sheetInfo;}}catch(e){si=null;}
      let os=null;
      try{const sh=dsheet||(w.meta&&w.meta.recSheet)||null;os=orderSim(sv.snap,parasOfWork(w),w.raw?speakerLines(w.raw):[],sh);}catch(e){os=null;}
      setDg({...diagnose(sv.snap,parasOfWork(w)),at:sv.at,sheetInfo:si,orderSim:os});
    }catch(e){setDerr(e.message);}
  }
  const [full,setFull]=useState(false);
  async function exportFile(){
    setDerr('');
    try{
      const w=dwork&&dwork.id===dsel?dwork:await getWork(dsel);
      const sv=loadDry(dsel);
      if(!sv){setDerr('אין תוצאה שמורה של בדיקה לעבודה הזו. צריך להריץ "בדיקה" פעם אחת.');return;}
      const r=exportErrors(sv.snap,parasOfWork(w),{full,ctx:2,name:w.name||''});
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.json],{type:'application/json'}));
      a.download='טעויות-דוברים-'+(w.name||'עבודה').replace(/[\\/:*?"<>|]/g,'_').slice(0,40)+(full?'-מלא':'-מקוצר')+'.json';a.click();URL.revokeObjectURL(a.href);
    }catch(e){setDerr(e.message);}
  }
  const show=(r,head)=>r&&(r.total?<div style={{marginTop:8}}>
    <p><b>{head}: {pct({n:r.total,ok:r.ok})}</b></p>
    <ul>{BUCKETS.map(b=><li key={b.id}>{b.label}: {pct(r.byLen[b.id])}</li>)}<li>פסקה שבה הדובר התחלף: {pct(r.turn)}</li><li>המשך של אותו דובר: {pct(r.same)}</li></ul>
    {r.pairs.length>0&&<><p className="hint">ההחלפות הנפוצות ביותר (היה ← נהיה):</p><ul>{r.pairs.map((p,i)=><li key={i}>{p.was} ← {p.now}: {p.n}</li>)}</ul>
    {r.examples&&<details><summary className="hint" style={{cursor:'pointer'}}>דוגמאות לטעויות הנפוצות</summary>{r.pairs.slice(0,3).map((p,i)=>{const ex=(r.examples[p.was+'\u0001'+p.now]||[]);return <div key={i} style={{fontSize:13,marginTop:4}}><b>{p.was} ← {p.now}</b>{ex.map((e,k)=><div key={k}>{['לא ידוע','בטוחה','לא בטוחה','לפי תווית'][e.cat||0]} · "{e.text}"{e.why?' · '+e.why:''}</div>)}</div>;})}</details>}</>}
  </div>:<p className="hint">לא נמצאו פסקאות להשוואה בין הזיהוי לנוסח הסופי.</p>);
  return (
    <div className="card">
      <h3>כמה זיהוי הדוברים צדק</h3>
      <p className="hint">משווה מי שהזיהוי החכם שייך לכל פסקה למי שנשאר אחרי התיקונים שלך, גם בעבודה שעוד לא הסתיימה (אחרי שהוחל זיהוי חכם). כך רואים איפה הוא טועה, ואחרי כל שיפור אפשר למדוד שוב. לא משנה כלום.</p>
      <div className="row"><button className="btn btn-ghost btn-sm" disabled={busy} onClick={run}>{busy?'מודדת...':'מדידה'}</button></div>
      {err&&<p className="err">{err}</p>}
      {r&&(r.total?<div style={{marginTop:8}}>
        <p><b>בסך הכול: {pct({n:r.total,ok:r.ok})}</b> ב-{r.jobs} עבודות.</p>
        {r.sources&&r.sources.length>0&&<p className="hint">{r.sources.map(x=>x.name+': '+x.ok+' מתוך '+x.n).join(' · ')}</p>}
        <ul>
          {BUCKETS.map(b=><li key={b.id}>{b.label}: {pct(r.byLen[b.id])}</li>)}
          <li>פסקה שבה הדובר התחלף: {pct(r.turn)}</li>
          <li>המשך של אותו דובר: {pct(r.same)}</li>
        </ul>
        {r.pairs.length>0&&<><p className="hint">ההחלפות הנפוצות ביותר (היה ← נהיה):</p>
          <ul>{r.pairs.map((p,i)=><li key={i}>{p.was} ← {p.now}: {p.n}</li>)}</ul></>}
      </div>:<p className="hint">{r.seen?`בדקתי ${r.seen} עבודות ולא הצלחתי להשוות דוברים באף אחת. ${r.noBefore?`ב-${r.noBefore} מהן לא נשמר שיוך דוברים מקורי או שאין שמות דוברים בנוסח הסופי. `:''}${r.noMatch?`ב-${r.noMatch} מהן לא נמצאו פסקאות שאפשר להצמיד לנוסח הסופי, או שהדוברים שם עדיין "דובר 1/2" בלי שמות. `:''}כדי שעבודה תימדד: הדוברים צריכים להיות מזוהים בשמות לפני הסיום, ובסיום (למידה) הם צריכים לקבל שמות אמיתיים.`:'עדיין אין עבודה עם תמונת מצב של הזיהוי החכם. בעבודה פתוחה צריך להריץ שוב "זיהוי דוברים מחדש" (או הכפתור המהיר), ואז המדידה תעבוד גם לפני הסיום.'}</p>)}
      <hr style={{margin:'14px 0'}}/>
      <h4 style={{margin:'0 0 4px'}}>בדיקה על עבודה קיימת (בלי לשנות אותה)</h4>
      <p className="hint">מריצה את הזיהוי החכם על עותק בזיכרון של הטקסט הגולמי שנשמר בעבודה, עם רשימת המשתתפים וסוג השיחה שלה, ומשווה לנוסח הסופי. העבודה לא משתנה ושום דבר לא נשמר. עולה כסף קטן על קריאה ל-Claude. אפשר לצרף את דף המקליט של העבודה (אקסל, צילום או PDF) לפני הבדיקה. עבודות חדשות שומרות אותו בעצמן.</p>
      {!dw?<div className="row"><button className="btn btn-ghost btn-sm" onClick={loadWorks}>בחירת עבודה</button></div>:
        <div className="row"><select value={dsel} onChange={async e=>{const v=e.target.value;setDsel(v);setDsheet(v?loadSheet(v):null);setDwork(null);setDr(null);if(v){try{setDwork(await getWork(v));}catch(x){setDerr(x.message);}}}}><option value="">בחרי עבודה</option>{dw.map(w=><option key={w.id} value={w.id}>{w.name||'ללא שם'}{w.status==='done'?' (גמורה)':''}</option>)}</select>
        <button className="btn btn-ghost btn-sm" disabled={!dsel||!!dbusy} onClick={dry}>{dbusy||'בדיקה (עולה כסף)'}</button>
        <button className="btn btn-ghost btn-sm" disabled={!dsel||!!dbusy} onClick={diag} title="עובד על התוצאה השמורה של הבדיקה האחרונה, בלי קריאה ל-Claude">אבחון טעויות (חינם)</button>
        <button className="btn btn-ghost btn-sm" disabled={!dsel||!!dbusy} onClick={exportFile} title="מוריד קובץ עם כל הפסקאות השגויות, הסיבה והקשר, לשליחה לבדיקה">ייצוא טעויות לקובץ</button>
        <label style={{fontSize:13}}><input type="checkbox" checked={full} onChange={e=>setFull(e.target.checked)}/> להשאיר את הטקסט המלא (ברירת מחדל: מקוצר ל-8 מילים, כי זה תוכן של לקוח)</label></div>}
      {dwork&&<div style={{marginTop:6}}><RecorderSheetInput sheet={dsheet||(dwork.meta&&dwork.meta.recSheet)} setSheet={x=>{setDsheet(x);saveSheet(dsel,x);}} client={(dwork.meta&&dwork.meta.client)||[]}/></div>}
      {derr&&<p className="err">{derr}</p>}
      {dg&&<div style={{marginTop:8}}>
        <p><b>אבחון: {dg.wrong} פסקאות שגויות מתוך {dg.assigned} משויכות</b> · {dg.unassigned} בלי שיוך ({dg.unassignedFixable} מהן היו נפתרות לפי תווית נקייה)</p>
        {dg.fillStats&&dg.fillStats.total>0&&<p className="hint">השלמה לפי תווית: {dg.fillStats.ok} נכונות מתוך {dg.fillStats.total}. בפסקאות עד 12 מילים: {dg.fillStats.shortOk} נכונות מתוך {dg.fillStats.shortN}. אם לא משלימים בפסקאות האלה, נעלמות {dg.fillStats.shortN-dg.fillStats.shortOk} טעויות ו-{dg.fillStats.shortOk} פסקאות נכונות עוברות ל"בלי שיוך".</p>}
        {dg.runSim&&<p className="hint">השלמה לפי רצף (אותה תווית צמודה, אדם אחד ברצף): היתה משלימה {dg.runSim.n} מתוך {dg.runSim.unassigned} פסקאות בלי שיוך, ו-{dg.runSim.ok} מהן נכונות.</p>}
        {dg.turnSim&&<p className="hint">היגיון דו-שיח: השלים {dg.turnSim.dialog.n} פסקאות ({dg.turnSim.dialog.ok} נכונות). העברת רשות דיבור: השלים {dg.turnSim.handover.n} ({dg.turnSim.handover.ok} נכונות). מתוך {dg.turnSim.unassigned} בלי שיוך.</p>}
        {dg.sheetInfo&&<p className="hint">דף המקליט היום: {dg.sheetInfo.rows} שורות, {dg.sheetInfo.named} עם שם, {dg.sheetInfo.short} קצרות מדי (פחות מ-3 מילים), {dg.sheetInfo.aligned} נמצאו בטקסט, {dg.sheetInfo.kept} נשארו כעוגן{dg.sheetInfo.noPerson?'. '+dg.sheetInfo.noPerson+' נפלו כי השם בדף לא תואם לאף אדם ברשימה ('+dg.sheetInfo.badNames.join(', ')+')':''}.</p>}
        {dg.orderSim&&(dg.orderSim.skip?<p className="hint">יישור סדר הדף: {dg.orderSim.skip}.</p>:<div className="hint">יישור סדר הדף ({dg.orderSim.rows} שורות, {dg.orderSim.anchors} עוגנים): היה משלים {dg.orderSim.all.n} פסקאות, {dg.orderSim.all.ok} נכונות. לפי מרחק מפסקה ידועה: {dg.orderSim.byDist.filter(b=>b.n).map(b=>(b.max?'עד '+b.max:'רחוק')+': '+b.ok+' מתוך '+b.n).join(' · ')}. בפסקאות שהושלמו לפי תווית ({dg.orderSim.labelFilled.n}): לפי תווית {dg.orderSim.labelFilled.labelOk} נכונות, לפי סדר הדף {dg.orderSim.labelFilled.orderOk}.</div>)}
        {dg.unBreak&&<details open><summary className="hint" style={{cursor:'pointer'}}>למה פסקאות נשארות בלי שיוך (לפי אורך; שכנים לפי הנוסח הסופי, כלומר תקרה)</summary>{dg.unBreak.filter(b=>b.n).map((b,i)=><div key={i} style={{fontSize:13}}>{b.name}: {b.n} פסקאות · התווית מצביעה על הדובר הנכון ב-{b.labelTopRight} · תווית מעורבת ב-{b.labelMixed} · שני שכנים משויכים ב-{b.bothNeighbours}, מהם אותו אדם ב-{b.sameNeighbour} ({b.sameNeighbourRight} נכון) · הקודמת הנכונה ב-{b.prevRight}</div>)}</details>}
        {dg.topBias&&<p className="hint">הדובר הנפוץ ביותר בשיוך: {dg.topBias.name} ({dg.topBias.n} פסקאות, {dg.topBias.wrong} מהן שגויות).</p>}
        <ol>{dg.causes.map(c=><li key={c.id} style={{marginBottom:6}}><b>{c.label}: {c.n}</b><div className="hint" style={{margin:0}}>פתרון מוצע: {c.fix}</div>
          <details><summary className="hint" style={{cursor:'pointer'}}>דוגמאות</summary>{c.examples.map((e,i)=><div key={i} style={{fontSize:13}}>"{e.text}" · {e.was} ← {e.now}{e.why?' · '+e.why:''}</div>)}</details></li>)}</ol>
        {dg.labels.length>0&&<details><summary className="hint" style={{cursor:'pointer'}}>תוויות התוכנה: כמה אנשים בכל אחת</summary>{dg.labels.map((l,i)=><div key={i} style={{fontSize:13}}>{l.label}: {l.n} פסקאות, הדובר העיקרי {l.top} ({l.share}%), {l.people} אנשים</div>)}</details>}
      </div>}
      {dr&&<>{dr.mode==='named'&&<p className="hint">הטקסט הגולמי השמור בעבודה כבר אחרי זיהוי חכם, ולכן הושווה ישירות, בלי קריאה ל-Claude.</p>}
        {dr.hasSheet?<p className="hint">נכלל דף מקליט ({dr.anchors} עוגנים).{dr.sheetInfo&&' בדף '+dr.sheetInfo.rows+' שורות, '+dr.sheetInfo.named+' עם שם, '+dr.sheetInfo.short+' קצרות מדי (פחות מ-3 מילים), '+dr.sheetInfo.aligned+' נמצאו בטקסט'+(dr.sheetInfo.noPerson?', מהן '+dr.sheetInfo.noPerson+' עם שם שלא תואם לאף אדם ברשימה ('+dr.sheetInfo.badNames.join(', ')+')':'')+'.'}</p>:<p className="hint">בלי דף מקליט.</p>}
        {dr.byCat&&<p className="hint">לפי סוג החלטה: {[[1,'בטוחות'],[2,'לא בטוחות (צהוב)'],[3,'הושלמו לפי תווית']].filter(([k])=>dr.byCat[k]).map(([k,l])=>l+': '+pct(dr.byCat[k])).join(' · ')}</p>}
        {dr.unknown>0&&<p className="hint">{dr.unknown} מתוך {dr.all} פסקאות נשארו בלי שיוך (אין ראיה), והן לא נספרות בדיוק.</p>}
        {dr.cost>0&&<p className="hint">עלות הבדיקה כ-{dr.cost.toFixed(2)} ₪.</p>}{show(dr,'דיוק הזיהוי החכם על העבודה')}</>}
    </div>
  );
}
