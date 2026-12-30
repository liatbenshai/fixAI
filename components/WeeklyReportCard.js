'use client';
// דוח שבועי: תיקונים בכל עבודה השבוע מול השבוע שעבר. קריאה בלבד.
import {useEffect,useState} from 'react';
import {listJobsForMining} from '../lib/db.js';
import {weeklyReport} from '../lib/weeklyReport.js';

export default function WeeklyReportCard(){
  const [r,setR]=useState(null);const [err,setErr]=useState('');
  useEffect(()=>{let off=false;
    listJobsForMining(80).then(j=>{if(!off)setR(weeklyReport(j));}).catch(e=>{if(!off)setErr(e.message);});
    return ()=>{off=true;};},[]);
  const a=r&&r.thisWeek,b=r&&r.lastWeek;
  return (
    <div className="card">
      <h3>דוח שבועי: כמה תיקנת</h3>
      <p className="hint">כמה מילים תיקנת אחרי העבודה של המערכת, בעבודות שנלמדו מהן השבוע (מיום ראשון) מול השבוע שעבר. פחות תיקונים ל-1,000 מילים אומר שהמערכת חוסכת לך יותר עבודה.</p>
      {err&&<p className="err">{err}</p>}
      {!r&&!err&&<p className="hint">טוענת...</p>}
      {r&&(!a.jobs&&!b.jobs?<p className="hint">עוד אין עבודות שנלמדו מהן בשבועיים האחרונים.</p>:<div>
        <p><b>השבוע:</b> {a.jobs} עבודות, {a.edits} תיקונים, {a.per1000} ל-1,000 מילים.</p>
        <p><b>שבוע שעבר:</b> {b.jobs} עבודות, {b.edits} תיקונים, {b.per1000} ל-1,000 מילים.</p>
        {r.change!=null&&<p><b>{r.change<0?`ירידה של ${-r.change}% בתיקונים. המערכת חוסכת יותר.`:r.change>0?`עלייה של ${r.change}% בתיקונים.`:'בלי שינוי.'}</b></p>}
        {a.list.length>0&&<ul>{a.list.map((x,i)=><li key={i}>{x.name}: {x.edits} תיקונים ({x.per1000} ל-1,000 מילים)</li>)}</ul>}
      </div>)}
    </div>
  );
}
