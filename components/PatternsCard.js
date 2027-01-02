'use client';
// סקירת הארכיון לקריאה בלבד. שום API של AI, שינוי כללים או שמירה במסד.
import {useState,useRef,useEffect,useMemo} from 'react';
import {listHistoryWorks,listHistoryJobs} from '../lib/db.js';
import {readParas,finalContentOf} from '../lib/doc.js';
import {contentOfText} from '../lib/learn.js';
import {loadDict} from '../lib/hebDict.js';
import HistoryContextPreview from './HistoryContextPreview.js';
import {buildHistoryReviewModel} from '../lib/learningV2/historyReviewModel.js';
import {scanHistory} from '../lib/learningV2/historyScan.js';

const pause=()=>new Promise(r=>setTimeout(r,0));
async function readPages(fetchPage,convert,cancelled,onProgress){
  const out=[];
  for(let from=0;!cancelled();from+=10){
    const page=await fetchPage(10,from);
    if(cancelled())break;
    out.push(...page.map(convert));onProgress(out.length);
    await pause();
    if(page.length<10)break;
  }
  return out;
}

export default function PatternsCard({rules=[],settings={},historyModel,onHistoryModel}){
  const [busy,setBusy]=useState(''),[error,setError]=useState(''),[result,setResult]=useState(null);
  const [filter,setFilter]=useState('all'),[search,setSearch]=useState('');
  const stop=useRef(false);
  useEffect(()=>()=>{stop.current=true;},[]);
  async function run(){
    stop.current=false;setResult(null);setError('');setBusy('טוענת את המילון העברי...');
    const cancelled=()=>stop.current;
    try{
      await loadDict();
      const works=await readPages(listHistoryWorks,w=>{
        const d=document.createElement('div');d.innerHTML=w.html||'';
        const {html,...rest}=w;
        return {...rest,final:finalContentOf(readParas(d),settings)};
      },cancelled,n=>setBusy('קוראת עבודות גמורות: '+n));
      const jobs=await readPages(listHistoryJobs,j=>({...j,final:contentOfText(j.final||'',settings.params)}),
        cancelled,n=>setBusy('קוראת השוואות שמורות: '+n));
      if(cancelled())return;
      const res=await scanHistory({works,jobs,rules,cancelled,yieldControl:pause,
        progress:(label,n,total)=>setBusy(label+': '+n+' / '+total)});
      if(res&&!cancelled())setResult(res);
    }catch(e){if(!cancelled())setError(e.message||String(e));}
    finally{setBusy('');}
  }
  const model=useMemo(()=>buildHistoryReviewModel(result),[result]);
  const visible=(result?.rows||[]).filter(r=>
    (filter==='all'||(filter==='new'&&!r.saved)||(filter==='conflict'&&(r.kept||r.reverse||r.validWord)))&&
    (r.wrong+' '+r.right+' '+r.example).includes(search.trim()));
  return <div className="card">
    <h2>למידה מהעבודות הקודמות — סקירת ראיות</h2>
    <p className="hint">השוואה בין בסיס התמלול לנוסח הסופי בעבודות גמורות, והשלמה מהשוואות שמורות. תיקון חוזר הוא ראיה לבדיקה, לא אישור לתיקון אוטומטי. הסקירה מתבצעת בדפדפן ללא כתיבה למסד וללא שליחת תמלילים למודל AI.</p>
    <div className="row">
      <button className="btn btn-run" disabled={!!busy} onClick={run}>{busy||'סריקת העבודות הקודמות'}</button>
      {busy&&<button className="btn btn-ghost" onClick={()=>{stop.current=true;setBusy('מבטלת...');}}>ביטול</button>}
    </div>
    {historyModel&&<div className="row">
      <p className="hint">פעילים בסבב הנוכחי {historyModel.count} הקשרים מהארכיון. ההצעות מוצגות במרכז בדיקה והאזנה, ללא שינוי נוסח.</p>
      <button className="btn btn-ghost" onClick={()=>onHistoryModel(null)}>כיבוי הצעות מהארכיון</button>
    </div>}
    {error&&<p className="err">{error}</p>}
    {result&&<>
      <div className="stats">
        <div className="stat"><b>{result.stats.compared}</b><span>השוואות לאחר סינון</span></div>
        <div className="stat"><b>{result.stats.fromWorks}</b><span>מתוכן עבודות גמורות</span></div>
        <div className="stat"><b>{result.stats.totalPatterns}</b><span>תיקונים ב־2 מקורות ומעלה</span></div>
      </div>
      <p className="hint">נקראו {result.stats.works} עבודות גמורות ו־{result.stats.jobs} השוואות. לא נספרו שוב {result.stats.duplicates} רשומות בעלות שם או בסיס זהה; דולגו {result.stats.incremental} השוואות מצטברות חלקיות, {result.stats.missing} ללא שני נוסחים ו־{result.stats.unnamed} ללא שם. השיוך היסטורי לפי שם ובסיס, לא מזהה הקלטה. נוסח סופי עשוי לכלול גם תיקוני מערכת.</p>
      <p className="hint">מוצגים עד 150 תיקונים חוזרים. “נשאר” הוא מופע שנמצא ללא שינוי בנוסח הסופי, לא אימות מפורש. הקשר נבדק גם בשיטה שבה כל עבודה נבחנת לפי העבודות האחרות בלבד. גם דפוס מבוסס הוא הצעה לבדיקה, לא אישור לתיקון.</p>
      <p className="hint">בין נוסח הבסיס לנוסח הסופי נמצאו {result.fidelity.missing} מילים שהוסרו, {result.fidelity.added} מילים שנוספו, {result.fidelity.replaced} קבוצות החלפה ו־{result.fidelity.sensitive} שינויים רגישים. אלו הבדלי נוסח שזוהו, לא טעויות הקלטה מאומתות.</p>
      <p className="hint">נמצאו {model.count} הקשרים משני הצדדים עם תמיכה בשלוש עבודות לפחות, ללא דוגמה נגדית באותו הקשר בבדיקה. ניתן להציג אותם כהצעות בתמליל אחר, לא כמחליפים אוטומטיים. ההפעלה נשמרת בזיכרון הדפדפן עד רענון או יציאה בלבד, לא במסד.</p>
      <button className="btn btn-run btn-sm" disabled={!model.count||!!busy||historyModel===model} onClick={()=>onHistoryModel(model)}>הפעלת הצעות במרכז הבדיקה</button>
      <HistoryContextPreview rows={result.rows}/>
      <div className="row">
        <input className="search" placeholder="חיפוש תיקון בעברית" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select className="search" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">כל הדפוסים</option><option value="new">טרם קיים כלל</option><option value="conflict">ראיות סותרות / תלויי הקשר</option>
        </select>
      </div>
      {!visible.length?<p className="hint">אין דפוסים להצגה בסינון הזה.</p>:<table className="memtable">
        <thead><tr><th>שינוי שנצפה</th><th>מקורות</th><th>תוקן</th><th>נשאר</th><th>ראיות והקשרים</th></tr></thead>
        <tbody>{visible.map(r=><tr key={r.key}>
          <td>{r.wrong} ← <b>{r.right}</b><small>{r.saved?'כלל קיים':'אין כלל קיים'}</small>
            {(r.kept>0||r.reverse>0||r.validWord)&&<small>נדרשת בדיקת הקשר{r.reverse>0?' · נמצא גם תיקון הפוך':''}</small>}</td>
          <td className="cnt">{r.works}</td><td className="cnt">{r.fixed}</td><td className="cnt">{r.kept}<small>{r.keptWorks} מקורות</small></td>
          <td className="ex"><details><summary>הצגת ראיות</summary>
            <p>{r.example}</p>
            {r.contexts.map(c=><div key={c.key} style={{marginTop:8}}>
              <b>{c.label}</b><p>תוקן {c.fixed}, נשאר {c.kept}, תוקן אחרת {c.other} ({c.works} מקורות מתקנים).</p>
              <p>{c.replay.status==='conflict'?'ראיות סותרות — לא להפעיל לבד':c.replay.status==='supported'?'הקשר נתמך בעבודות נוספות — הצעה לבדיקה':'אין עדיין מספיק מקורות לבדיקת ההקשר'}
                {c.replay.attempts>0?' · בבדיקה ללא העבודה הנבחנת: '+c.replay.agree+' תואמים, '+c.replay.disagree+' סותרים מתוך '+c.replay.attempts+' מופעים':''}</p>
            </div>)}
            {r.evidence.map((e,i)=><p key={i}>{e.name} — תוקן {e.fixed}, נשאר {e.kept}</p>)}
          </details></td>
        </tr>)}</tbody>
      </table>}
    </>}
  </div>;
}
