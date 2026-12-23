'use client';
import {useEffect,useState} from 'react';
import {readParas} from '../lib/doc.js';
import {exportWord} from '../lib/export.js';
import {listWorks,getWork} from '../lib/db.js';
import {fullNamesFor} from '../lib/names.js';

// ייצוא חלק מהתמליל (מפסקה עד פסקה), ומיזוג כמה עבודות לקובץ אחד.
// לא מפעיל למידה ולא משנה את העבודה: זה רק קובץ להורדה.
export default function ExportParts({work,settings,paras,info,templateId}){
  const total=paras.length;
  const [from,setFrom]=useState('1');const [to,setTo]=useState('');
  const [msg,setMsg]=useState('');const [busy,setBusy]=useState(false);
  const [works,setWorks]=useState(null);const [pick,setPick]=useState([]);   // pick: מזהי עבודות אחרות, לפי סדר הבחירה
  const folder=work.meta&&work.meta.folder;
  useEffect(()=>{listWorks().then(l=>setWorks(l.filter(w=>w.id!==work.id&&(!folder||(w.meta&&w.meta.folder)===folder)))).catch(()=>setWorks([]));},[work.id,folder]);
  const num=(v,d)=>{const n=parseInt(String(v).replace(/\D/g,''),10);return n>0?n:d;};

  async function part(){
    const a=num(from,1),b=Math.min(num(to,total),total);
    if(a>b||a>total){setMsg('הטווח לא תקין. בתמליל יש '+total+' פסקאות.');return;}
    setBusy(true);setMsg('');
    try{
      const warn=await exportWord({settings,paras:paras.slice(a-1,b),templateId,info:{...info,fName:(info.fName||'תמליל')+' - חלק (שורות '+a+'-'+b+')'}});
      setMsg(warn||'ירד קובץ עם שורות '+a+' עד '+b+'. התמליל המלא נשאר שמור במערכת.');
    }catch(e){setMsg('הייצוא נכשל: '+e.message);}
    setBusy(false);
  }
  async function merged(){
    if(!pick.length)return;
    setBusy(true);setMsg('');
    try{
      let all=[...paras];const fn={...(info.fullNames||{})};
      for(const id of pick){
        const w=await getWork(id);const d=document.createElement('div');d.innerHTML=w.html||'';
        all=all.concat(readParas(d));
        const f2=fullNamesFor(settings,w,w.speakers||[]);
        for(const k in f2)if(!fn[k])fn[k]=f2[k];
      }
      const warn=await exportWord({settings,paras:all,templateId,info:{...info,fullNames:fn}});
      setMsg(warn||'ירד קובץ אחד עם '+all.length.toLocaleString('he-IL')+' פסקאות: העבודה הזו ואחריה העבודות שבחרת. דוברים עם אותו שם מאוחדים.');
    }catch(e){setMsg('המיזוג נכשל: '+e.message);}
    setBusy(false);
  }
  const toggle=id=>setPick(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);
  return (
    <div style={{marginTop:14,paddingTop:10,borderTop:'1px solid var(--line)'}}>
      <h3 style={{margin:'0 0 4px'}}>ייצוא חלק מהתמליל</h3>
      <p className="tip" style={{marginTop:0}}>לסיום יום עבודה: מורידים את מה שכבר גמור. מספרי השורות הם אלה שמופיעים בשולי העורך (בתמליל הזה יש {total.toLocaleString('he-IL')}). התמליל המלא נשאר שמור במערכת, ובסוף מייצאים אותו בכפתור למעלה, כבר מאוחד.</p>
      <div className="row" style={{alignItems:'center',gap:6}}>
        <span>משורה</span><input className="search" style={{width:80,minWidth:0}} inputMode="numeric" value={from} onChange={e=>setFrom(e.target.value)}/>
        <span>עד שורה</span><input className="search" style={{width:80,minWidth:0}} inputMode="numeric" placeholder={String(total)} value={to} onChange={e=>setTo(e.target.value)}/>
        <button className="btn btn-ghost" disabled={busy||!total} onClick={part}>הורדת החלק</button>
      </div>
      {works&&works.length>0&&<>
        <h3 style={{margin:'14px 0 4px'}}>מיזוג כמה עבודות לקובץ אחד</h3>
        <p className="tip" style={{marginTop:0}}>אם עבדת על כל חלק כעבודה נפרדת: בוחרים את העבודות לפי הסדר שבו הן יבואו אחרי העבודה הזו.</p>
        {works.map(w=>{const i=pick.indexOf(w.id);return <label key={w.id} className="row" style={{gap:6,alignItems:'center',cursor:'pointer'}}>
          <input type="checkbox" checked={i>=0} onChange={()=>toggle(w.id)}/><span>{w.name}</span>{i>=0&&<b>({i+2})</b>}</label>;})}
        <button className="btn btn-ghost" style={{marginTop:6}} disabled={busy||!pick.length} onClick={merged}>הורדת קובץ ממוזג</button>
      </>}
      {msg&&<p className="hint" style={{color:'var(--primary-dark)',marginTop:6}}>{msg}</p>}
    </div>
  );
}
