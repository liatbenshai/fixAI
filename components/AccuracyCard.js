'use client';
// "כמה הזיהוי צדק": מודד על עבודות שסיימת, איפה הוא טועה (שורות קצרות, חילוף דוברים). קריאה בלבד, לא משנה כלום.
import {useState} from 'react';
import {listJobsForAccuracy,listWorksForAccuracy} from '../lib/db.js';
import {readParas} from '../lib/doc.js';
import {measureAccuracy,measureSnaps,BUCKETS} from '../lib/speakerAccuracy.js';

const pct=(o)=>o.n?Math.round(100*o.ok/o.n)+'% ('+o.ok+' מתוך '+o.n+')':'אין נתונים';

export default function AccuracyCard(){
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
    </div>
  );
}
