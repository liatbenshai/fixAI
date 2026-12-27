'use client';
/* ארכיון: עבודות שסימנת שהסתיימו, לפי תיקיות. נשמרות 30 יום ואז נמחקות לבד.
   מחיקה (לבד או ידנית) לא נוגעת בזיכרון: הלמידה מהתיקונים נשמרה כבר כשהעבודה סומנה שהסתיימה. */
import {useEffect,useState} from 'react';
import LearnedList from '../LearnedList.js';
import {listWorks,deleteWork} from '../../lib/db.js';
import {foldersOf} from '../../lib/folders.js';
import {isDone,workSecOf,fmtWork,workRatio} from '../../lib/progress.js';
import {doneAtOf,purgeDate,purgeOld,reopenWork,KEEP_DAYS} from '../../lib/finish.js';

const fmtD=d=>new Date(d).toLocaleDateString('he-IL',{day:'numeric',month:'numeric',year:'2-digit'});

export default function ArchivePage({settings,onOpen,onGone,onMoved}){
  const [works,setWorks]=useState(null);
  const [err,setErr]=useState('');const [opened,setOpened]=useState({});   // תיקיות פתוחות: כולן סגורות עד שלוחצים
  const load=()=>listWorks().then(async ws=>{
    const gone=await purgeOld(ws);if(gone.length&&onGone)gone.forEach(onGone);
    setWorks(ws.filter(w=>isDone(w)&&!gone.includes(w.id)));
  }).catch(e=>{setWorks([]);setErr(e.message);});
  useEffect(()=>{load();},[]);
  const folders=foldersOf(settings);

  async function del(ws,label){
    if(!confirm(`למחוק לצמיתות ${label}? מה שהמערכת למדה מהתיקונים נשאר.`))return;
    for(const w of ws){try{await deleteWork(w.id);if(onGone)onGone(w.id);}catch(e){setErr(e.message);break;}}
    load();
  }
  async function back(w){
    try{const r=await reopenWork(w);if(onMoved)onMoved(w.id,r.meta,r.status);setWorks(x=>x.filter(y=>y.id!==w.id));}catch(e){setErr(e.message);}
  }
  const groups=[...folders.map(f=>({f,list:(works||[]).filter(w=>w.meta&&w.meta.folder===f.id)})),
    {f:null,list:(works||[]).filter(w=>!(w.meta&&w.meta.folder&&folders.some(f=>f.id===w.meta.folder)))}].filter(g=>g.list.length);
  return (
    <div className="wrap one">
      <div className="card">
        <h2>ארכיון: עבודות שהסתיימו</h2>
        <p className="hint" style={{marginTop:0}}>כל עבודה נשמרת כאן {KEEP_DAYS} יום מהיום שסימנת שהיא הסתיימה, כגיבוי, ואז נמחקת לבד. אפשר למחוק קודם, או להחזיר לעבודה. מחיקה לא פוגעת במה שהמערכת למדה.</p>
        {err&&<p className="err">{err}</p>}
        {works===null?<p className="empty">טוענת...</p>:!groups.length?<p className="empty">הארכיון ריק.</p>:
        groups.map(({f,list})=>{const key=f?f.id:'none';return (
          <div key={key} className="arch-group">
            <div className="folder-head">
              <button className="lnk" onClick={()=>setOpened(c=>({...c,[key]:!c[key]}))}>{opened[key]?'▾':'◂'} 📁 <b>{f?f.name:'בלי תיקייה'}</b></button>
              <span className="cnt">{list.length===1?'עבודה אחת':list.length+' עבודות'}</span>
              <span className="fh-btns"><button className="btn btn-danger btn-sm" onClick={()=>del(list,`את כל ${list.length} העבודות של "${f?f.name:'בלי תיקייה'}" מהארכיון`)}>מחיקת כולן</button></span>
            </div>
            {opened[key]&&<table><tbody>{list.map(w=>(
              <tr key={w.id}>
                <td><b style={{fontWeight:500}}>{w.name}</b>{w.meta&&w.meta.fLen&&<small className="cnt"> · {w.meta.fLen}</small>}{workSecOf(w)>0&&<small className="cnt"> · עבודה {fmtWork(workSecOf(w))}{workRatio(w)!=null?' (פי '+workRatio(w)+')':''}</small>}{w.meta&&w.meta.lastLearn&&<LearnedList items={w.meta.lastLearn.items}/>}</td>
                <td className="cnt">הסתיימה {fmtD(doneAtOf(w))}</td>
                <td className="cnt">תימחק ב-{fmtD(purgeDate(w))}</td>
                <td style={{whiteSpace:'nowrap'}}>
                  <button className="btn btn-ghost btn-sm" onClick={()=>onOpen(w.id,'export')}>ייצוא שוב</button>{' '}
                  <button className="btn btn-ghost btn-sm" onClick={()=>back(w)}>החזרה לעבודה</button>{' '}
                  <button className="btn btn-danger btn-sm" onClick={()=>del([w],`את "${w.name}"`)}>מחיקה</button>
                </td>
              </tr>))}</tbody></table>}
          </div>);})}
      </div>
    </div>
  );
}
