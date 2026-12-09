'use client';
import {useState} from 'react';
import {useAutocorrect,upsertAutocorrect,deleteAutocorrect,readAcFile} from '../lib/autocorrect.js';
import {triggerDL} from '../lib/files.js';

// עמוד החלפות אוטומטיות (קיצור -> מילה מלאה בזמן הקלדה)
export default function AutocorrectPage({settings,setSettings}){
  const ac=useAutocorrect();
  const on=settings.autocorrectOn!==false;
  const [q,setQ]=useState('');
  const [nf,setNf]=useState('');const [nt,setNt]=useState('');
  const [msg,setMsg]=useState('');const [busy,setBusy]=useState(false);
  const list=ac.list||[];
  const shown=(q?list.filter(r=>r.src.includes(q)||r.dst.includes(q)):list).slice(0,200);
  async function add(){
    if(!nf.trim()||!nt.trim())return;
    try{await upsertAutocorrect([{src:nf,dst:nt}]);setNf('');setNt('');setMsg('');}catch(e){setMsg(e.message);}
  }
  async function imp(ev){
    const f=ev.target.files[0];ev.target.value='';if(!f)return;
    setBusy(true);setMsg('קוראת את הקובץ...');
    try{
      const rows=await readAcFile(f);
      if(!rows.length){setMsg('לא נמצאו בקובץ זוגות של "מקלידים" ו"מוחלף ב-". כל שורה צריכה להיות קיצור, Tab והמילה המלאה, או טבלה עם שתי עמודות.');}
      else{setMsg(`נמצאו ${rows.length.toLocaleString('he-IL')} ערכים, שומרת...`);const n=await upsertAutocorrect(rows);setMsg(`נשמרו ${n.toLocaleString('he-IL')} ערכים.`);}
    }catch(e){setMsg('הייבוא נכשל: '+e.message);}
    setBusy(false);
  }
  function exp(){
    triggerDL(new Blob(['\uFEFF'+list.map(r=>r.src+'\t'+r.dst).join('\n')],{type:'text/plain;charset=utf-8'}),'החלפה-אוטומטית.txt');
  }
  async function del(src){try{await deleteAutocorrect(src);}catch(e){setMsg(e.message);}}
  return (
    <div className="card">
      <h2>החלפה אוטומטית בזמן הקלדה</h2>
      <p className="hint">כמו בוורד: קיצור ואחריו רווח או סימן פיסוק מוחלף לבד. כל ערך עובד גם עם תחיליות (הע'ד, כע'ד, וכשע'ד), בלי להוסיף אותן. Ctrl+Z מחזיר. אפשר להוסיף ערכים גם מתוך מסך העבודה, עם Ctrl+4.</p>
      <label className="opt"><input type="checkbox" checked={on} onChange={e=>setSettings({autocorrectOn:e.target.checked})}/><span><b>החלפה אוטומטית פעילה</b> <small style={{display:'inline'}}>{ac.list?`${list.length.toLocaleString('he-IL')} ערכים`:'טוענת...'}</small></span></label>
      {ac.err&&<p className="err">{ac.err}</p>}
      <div className="row">
        <input className="search" style={{minWidth:110,flex:1}} placeholder="מקלידים, למשל ע'ד" value={nf} onChange={e=>setNf(e.target.value)}/>
        <input className="search" style={{minWidth:140,flex:2}} placeholder="מוחלף ב-, למשל עורך דין" value={nt} onChange={e=>setNt(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add();}}/>
        <button className="btn btn-primary btn-sm" onClick={add}>הוספה</button>
      </div>
      <div className="row">
        <label className="btn btn-ghost btn-sm">{busy?'מייבאת...':'ייבוא מקובץ (Word, Excel, JSON, TXT)'}<input type="file" accept=".txt,.tsv,.csv,.docx,.xlsx,.json" hidden disabled={busy} onChange={imp}/></label>
        {list.length>0&&<button className="btn btn-ghost btn-sm" onClick={exp}>גיבוי לקובץ</button>}
      </div>
      <p className="hint" style={{marginTop:6}}>בקובץ: כל שורה היא קיצור, Tab והמילה המלאה. בוורד או באקסל: טבלה, עמודה ראשונה הקיצור ושנייה המילה המלאה. ערך שכבר קיים מתעדכן.</p>
      {msg&&<p className="hint" style={{color:'var(--primary-dark)'}}>{msg}</p>}
      {list.length>0&&<>
        <input className="search" style={{width:'100%',margin:'6px 0'}} placeholder="חיפוש ברשימה" value={q} onChange={e=>setQ(e.target.value)}/>
        <div style={{maxHeight:320,overflowY:'auto'}}>
        <table><tbody>
          {shown.map(r=>(
            <tr key={r.src}><td style={{fontWeight:500}}>{r.src}</td><td>{r.dst}</td>
              <td style={{width:40}}><button className="btn btn-danger btn-sm" onClick={()=>del(r.src)}>✕</button></td></tr>))}
        </tbody></table></div>
        {(q?list.filter(r=>r.src.includes(q)||r.dst.includes(q)).length:list.length)>200&&<p className="hint">מוצגים 200 ראשונים. אפשר לחפש.</p>}
      </>}
    </div>
  );
}

