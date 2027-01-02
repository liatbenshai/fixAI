'use client';
import {useState} from 'react';
import {previewHistoryContexts} from '../lib/learningV2/historyContextPreview.js';

export default function HistoryContextPreview({rows}){
  const [sample,setSample]=useState(''),[matches,setMatches]=useState(null);
  return <div className="lg" style={{marginTop:12}}>
    <b>נסי את מה שנלמד מההיסטוריה על משפט משלך</b>
    <p className="hint">הבדיקה מציגה רק חלופות שיש להן הקשר תואם בין הדפוסים שנמצאו. היא אינה מתקנת את הטקסט, אינה משנה שום כלל ואינה שולחת אותו לשרת.</p>
    <textarea className="search" style={{width:'100%',minHeight:80}} maxLength={5000} value={sample}
      placeholder="למשל: אני הלכתי אם חברים..." onChange={e=>{setSample(e.target.value);setMatches(null);}}/>
    <button className="btn btn-primary btn-sm" disabled={!sample.trim()} onClick={()=>setMatches(previewHistoryContexts(sample,rows))}>בדיקת הקשרים במשפט</button>
    {matches&&(!matches.length?<p className="hint">לא נמצא הקשר מתאים בדפוסים שנבדקו. הטקסט נשאר ללא שינוי.</p>:
      matches.map((m,i)=><div key={i} style={{marginTop:8}}>
        שורה {m.line}, מילה {m.index+1}: <b>{m.wrong} ← {m.right}</b>{m.reverse>0?' · קיימת גם ראיה לתיקון הפוך':''}
        {m.contexts.map(c=><p className="ex" key={c.key}>{c.label}: {c.works} עבודות מתקנות, {c.kept+c.other} מופעים סותרים — {c.replay.status==='supported'?'הצעה נתמכת':c.replay.status==='conflict'?'סתירה, נדרשת בדיקה':'אין די ראיות עצמאיות'}</p>)}
      </div>))}
  </div>;
}
