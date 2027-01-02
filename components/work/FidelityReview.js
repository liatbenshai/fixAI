'use client';
import {useState} from 'react';
import {parseLines,tsSeconds} from '../../lib/engine.js';
import {compareSpeech} from '../../lib/fidelityV2/compare.js';

const LABEL={missing:'מילים שנעלמו',added:'מילים שנוספו',replacement:'החלפת נוסח'};
export default function FidelityReview({raw,baseline,getCurrent,onJump}){
  const [source,setSource]=useState(raw?.trim()?'raw':'baseline');
  const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[filter,setFilter]=useState('all'),[error,setError]=useState('');
  if(!raw?.trim()&&!baseline?.trim())return null;
  function scan(){
    setBusy(true);setResult(null);setError('');
    setTimeout(()=>{
      try{
        const original=source==='raw'?parseLines(raw,raw.split('\n').map(tsSeconds)).map(x=>({text:x.content,t:x.t})): [{text:baseline}];
        setResult(compareSpeech(original,getCurrent()));
      }catch(e){setError(e.message||String(e));}finally{setBusy(false);}
    },0);
  }
  const visible=(result?.changes||[]).filter(c=>filter==='all'||(filter==='risk'?c.risks.length:c.kind===filter));
  return <div className="card" style={{marginTop:8}}>
    <h3>בדיקת נאמנות למקור</h3>
    <p className="hint">השוואה מקומית בין נוסחים בלבד, לא להקלטה. שינויים בתמליל עשויים להיות תיקונים מקצועיים לגיטימיים, כולל כתיב מספרי. לחצי על ממצא כדי להגיע לפסקה המתאימה ולבדוק בהאזנה.</p>
    <div className="row">
      <select value={source} onChange={e=>{setSource(e.target.value);setResult(null);}} disabled={busy}>
        {raw?.trim()&&<option value="raw">פלט תמלול גולמי</option>}
        {baseline?.trim()&&<option value="baseline">נוסח הבסיס אחרי עיבוד</option>}
      </select>
      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={scan}>{busy?'משווה...':'בדיקת שינויים'}</button>
    </div>
    {error&&<p className="err">{error}</p>}
    {result&&<>
      <p className="hint">{result.totals.missing} מילים חסרות · {result.totals.added} מילים שנוספו · {result.totals.replaced} קבוצות החלפה · {result.totals.sensitive} שינויים רגישים.</p>
      <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">כל השינויים</option><option value="risk">שינויים רגישים</option><option value="missing">השמטות</option><option value="added">תוספות</option><option value="replacement">החלפות</option></select>
      <div style={{maxHeight:360,overflow:'auto'}}>
        {visible.map((c,i)=><div className="lg" key={i} style={{marginTop:6}}>
          <b>{LABEL[c.kind]}</b>{c.risks.length>0&&<small> · {c.risks.join(', ')}</small>}
          <p className="ex">מקור: {c.before||'—'}<br/>נוכחי: {c.after||'—'}</p>
          {c.context&&<p className="ex">{c.context}</p>}
          {c.row!=null&&<button className="btn btn-ghost btn-sm" onClick={()=>onJump(c)}>{c.approx?'מעבר לפסקה סמוכה (מיקום משוער)':'מעבר לפסקה'}</button>}
        </div>)}
        {!visible.length&&<p className="hint">אין שינויים להצגה בסינון זה. אין בכך אישור לדיוק ההקלטה.</p>}
      </div>
      {!!result.omitted&&<p className="hint">מוצגים 250 השינויים הראשונים. עוד {result.omitted} נספרו אך לא מוצגים.</p>}
      <p className="hint">הבדיקה משקפת את מצב התמליל בעת הסריקה; לאחר עריכה אפשר להריץ מחדש.</p>
    </>}
  </div>;
}
