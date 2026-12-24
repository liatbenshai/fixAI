'use client';
/* עמוד הבית: התיקיות של העבודות הפעילות, כמו תיקיות במחשב. לכל תיקייה: כמה קבצים, אורך, אחוז ביצוע ותאריך יעד.
   לחיצה על תיקייה פותחת את הקבצים שבה. עבודה שהסתיימה עוברת לארכיון. */
import {useEffect,useState} from 'react';
import {listWorks,deleteWork,updateWork} from '../../lib/db.js';
import {fmtTime} from '../../lib/doc.js';
import {foldersOf,newFolderId} from '../../lib/folders.js';
import {listTemplates} from '../../lib/templates.js';
import {isDone,workPct,remainSec,folderStats,dueInfo,workSecOf,fmtWork,workRatio} from '../../lib/progress.js';
import {finishWork,purgeOld} from '../../lib/finish.js';
import {NewWork,FolderForm,folderSummary} from '../NewWork.js';
import BulkUpload from '../BulkUpload.js';

const NONE='none';

function Bar({pct}){return <div className="pbar" title={pct==null?'':pct+'%'}><i style={{width:(pct||0)+'%'}}/></div>;}
function Due({iso}){const d=dueInfo(iso);if(!d)return null;return <span className={'due '+d.cls}>יעד {d.date} · {d.txt}</span>;}

export default function HomePage({rules,settings,setSettings,refreshRules,currentId,onOpen,onCreated,onMoved,onRenamed,onGone}){
  const [works,setWorks]=useState(null);
  const [err,setErr]=useState('');const [msg,setMsg]=useState('');
  const [adding,setAdding]=useState(null);   // null, או {folder}
  const [bulk,setBulk]=useState(null);       // null, או {folder}: העלאת כמה הקלטות
  const [editF,setEditF]=useState(null);     // 'new' או id של תיקייה
  const [open,setOpen]=useState(null);       // התיקייה הפתוחה (id או NONE)
  const [busy,setBusy]=useState('');
  const [tplList,setTplList]=useState([]);
  useEffect(()=>{listTemplates().then(setTplList).catch(()=>{});},[editF]);
  const folders=foldersOf(settings);
  const load=()=>listWorks().then(async ws=>{
    // הארכיון שומר עבודות 30 יום. מה שעבר את זה נמחק (הלמידה נשארת)
    const gone=await purgeOld(ws);
    if(gone.length&&onGone)gone.forEach(onGone);
    setWorks(ws.filter(w=>!gone.includes(w.id)));
  }).catch(e=>{setWorks([]);setErr(e.message);});
  useEffect(()=>{load();},[]);

  if(adding||(works&&!works.length&&!err&&!folders.length))return <NewWork rules={rules} settings={settings} setSettings={setSettings}
    folderId={adding&&adding.folder}
    onCancel={works&&(works.length||folders.length)?()=>setAdding(null):null}
    onCreated={(w,file)=>{setAdding(null);onCreated(w,file);}}/>;

  if(bulk)return <BulkUpload rules={rules} settings={settings} folderId={bulk.folder}
    onDone={()=>{setBulk(null);setWorks(null);load();}} onCancel={()=>setBulk(null)}/>;

  const active=(works||[]).filter(w=>!isDone(w));
  const archived=(works||[]).filter(isDone).length;
  const inFolder=(f)=>active.filter(w=>f?(w.meta&&w.meta.folder===f.id):!(w.meta&&w.meta.folder&&folders.some(x=>x.id===w.meta.folder)));

  async function del(w){
    if(!confirm(`למחוק את "${w.name}"? הזיכרון של המערכת לא נפגע.`))return;
    try{await deleteWork(w.id);if(onGone)onGone(w.id);load();}catch(e){setErr(e.message);}
  }
  async function finish(ws,label){
    if(!ws.length)return;
    if(!confirm(`לסמן ש${label} הסתיימה? ${ws.length>1?'הקבצים יעברו':'העבודה תעבור'} לארכיון ל-30 יום. קודם המערכת לומדת מהתיקונים, כך שגם אחרי המחיקה שום דבר שנלמד לא הולך לאיבוד.`))return;
    setErr('');setMsg('');
    for(const w of ws){
      setBusy(w.id);
      try{const r=await finishWork(w,{rules,settings,setSettings,refreshRules});setWorks(x=>x.map(y=>y.id===w.id?{...y,...r.patch}:y));if(onMoved)onMoved(w.id,r.patch.meta,r.patch.status);}
      catch(e){setErr(`"${w.name}" לא סומנה: ${e.message}`);break;}
    }
    setBusy('');setMsg(ws.length>1?'הקבצים עברו לארכיון.':`"${ws[0].name}" עברה לארכיון.`);
  }
  function saveFolder(id,v){
    if(id==='new')setSettings({folders:[...folders,{id:newFolderId(),...v}]});
    else setSettings({folders:folders.map(f=>f.id===id?{...f,...v}:f)});
    setEditF(null);
  }
  function delFolder(f){
    const n=(works||[]).filter(w=>w.meta&&w.meta.folder===f.id).length;
    if(!confirm(n?`למחוק את התיקייה "${f.name}"? ${n} הקבצים שבה לא יימחקו, הם יעברו ל"בלי תיקייה".`:`למחוק את התיקייה "${f.name}"?`))return;
    setSettings({folders:folders.filter(x=>x.id!==f.id)});
    (works||[]).filter(w=>w.meta&&w.meta.folder===f.id).forEach(w=>move(w,''));
    setOpen(null);
  }
  async function rename(w){
    const n=prompt('שם חדש לעבודה:',w.name);if(!n||!n.trim()||n.trim()===w.name)return;
    setWorks(ws=>ws.map(x=>x.id===w.id?{...x,name:n.trim()}:x));
    try{await updateWork(w.id,{name:n.trim()});if(onRenamed)onRenamed(w.id,n.trim());}catch(e){setErr(e.message);}
  }
  async function setMeta(w,patch){
    const meta={...(w.meta||{}),...patch};Object.keys(patch).forEach(k=>{if(patch[k]==null||patch[k]==='')delete meta[k];});
    setWorks(ws=>ws.map(x=>x.id===w.id?{...x,meta}:x));
    try{await updateWork(w.id,{meta});if(onMoved)onMoved(w.id,meta);}catch(e){setErr(e.message);}
  }
  const move=(w,fid)=>setMeta(w,{folder:fid||null});

  /* ---------- תיקייה פתוחה: הקבצים שבה ---------- */
  if(open&&(open===NONE||folders.some(x=>x.id===open))){
    const f=open===NONE?null:folders.find(x=>x.id===open);
    const list=inFolder(f);const st=folderStats(list,f);
    return (
      <div className="wrap one">
        <div className="card">
          <div className="fv-head">
            <button className="btn btn-ghost btn-sm" onClick={()=>{setOpen(null);setEditF(null);}}>→ כל התיקיות</button>
            <h2>📂 {f?f.name:'בלי תיקייה'}</h2>
            {f&&f.order&&<span className="cnt">הזמנה {f.order}</span>}
            {f&&<Due iso={st.due}/>}
          </div>
          {f&&editF===f.id?<FolderForm settings={settings} init={f} onSave={v=>saveFolder(f.id,v)} onCancel={()=>setEditF(null)}/>:
            f&&<p className="hint" style={{marginTop:0}}>{folderSummary(f,tplList,settings)}</p>}
          <div className="row" style={{marginTop:0,marginBottom:10}}>
            <button className="btn btn-primary btn-sm" onClick={()=>setAdding({folder:f?f.id:''})}>+ קובץ לתיקייה</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setBulk({folder:f?f.id:''})} title="בוחרים כמה הקלטות (ותמלולים) בבת אחת, ונוצרת עבודה לכל אחת">+ כמה הקלטות בבת אחת</button>
            {f&&editF!==f.id&&<button className="btn btn-ghost btn-sm" onClick={()=>setEditF(f.id)}>עריכת התיקייה</button>}
            {list.length>1&&<button className="btn btn-ok btn-sm" onClick={()=>finish(list,'כל העבודות בתיקייה')}>✓ כל התיקייה הסתיימה</button>}
            {f&&<button className="btn btn-danger btn-sm" onClick={()=>delFolder(f)}>מחיקת התיקייה</button>}
          </div>
          {msg&&<p className="hint" style={{color:'var(--primary-dark)'}}>{msg}</p>}
          {err&&<p className="err">{err}</p>}
          {!list.length?<p className="empty">אין כרגע קבצים פתוחים בתיקייה.</p>:
          <table className="fv-table"><thead><tr><th>שם</th><th>אורך</th><th>ביצוע</th><th>נשאר לתקן</th><th>זמן עבודה</th><th>יעד</th><th>עודכן</th><th></th></tr></thead><tbody>
            {list.map(w=>{const p=workPct(w);const m=w.meta||{};return (
              <tr key={w.id} className={w.id===currentId?'cur':''}>
                <td><b style={{fontWeight:500}}>{w.name}</b>{m.audioName&&<small className="cnt" style={{display:'block'}}>{m.audioName}</small>}</td>
                <td className="cnt">{m.fLen||''}</td>
                <td className="pct-cell"><Bar pct={p}/><small>{p==null?'—':p+'%'}</small></td>
                <td className="cnt">{remainSec(w)==null?'—':fmtTime(remainSec(w),true)}</td>
                <td className="cnt" title="זמן עבודה בפועל מול אורך ההקלטה">{workSecOf(w)?fmtWork(workSecOf(w)):''}{workRatio(w)!=null&&<small style={{display:'block'}}>פי {workRatio(w)} מהאורך</small>}</td>
                <td><input type="date" className="due-date" value={m.due||''} onChange={e=>setMeta(w,{due:e.target.value})} title="תאריך יעד לקובץ"/></td>
                <td className="cnt">{new Date(w.updated_at).toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'})}</td>
                <td style={{whiteSpace:'nowrap'}}>
                  <button className="btn btn-primary btn-sm" onClick={()=>onOpen(w.id,'work')} title={m.lastPos&&m.lastPos.t?'חוזר למקום שבו עצרת':''}>{m.lastPos&&m.lastPos.t?'המשך משם ('+fmtTime(m.lastPos.t,true)+')':'מסך עבודה'}</button>{' '}
                  <button className="btn btn-ghost btn-sm" onClick={()=>onOpen(w.id,'export')}>ייצוא</button>{' '}
                  <button className="btn btn-ok btn-sm" disabled={!!busy} onClick={()=>finish([w],'העבודה')}>{busy===w.id?'לומדת...':'✓ הסתיימה'}</button>{' '}
                  {folders.length>0&&<select className="mv" value={m.folder||''} onChange={e=>move(w,e.target.value)} title="העברה לתיקייה">
                    <option value="">בלי תיקייה</option>{folders.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}{' '}
                  <button className="btn btn-ghost btn-sm" onClick={()=>rename(w)}>שינוי שם</button>{' '}
                  <button className="btn btn-danger btn-sm" onClick={()=>del(w)}>מחיקה</button>
                </td>
              </tr>);})}
          </tbody></table>}
        </div>
      </div>
    );
  }

  /* ---------- כל התיקיות ---------- */
  const tiles=[...folders.map(f=>({f,list:inFolder(f)})),{f:null,list:inFolder(null)}].filter(t=>t.f||t.list.length);
  const busyT=tiles.filter(t=>t.list.length).sort((a,b)=>{
    const da=folderStats(a.list,a.f).due||'9',db=folderStats(b.list,b.f).due||'9';return da<db?-1:da>db?1:0;});
  const idle=tiles.filter(t=>!t.list.length);
  const tile=({f,list})=>{
    const st=folderStats(list,f);const key=f?f.id:NONE;
    return (
      <button key={key} className={'ftile'+(list.length?'':' idle')} onClick={()=>setOpen(key)}>
        <span className="ft-icon">{list.length?'📂':'📁'}</span>
        <b className="ft-name">{f?f.name:'בלי תיקייה'}</b>
        {list.length>0?<>
          <span className="ft-line">{list.length===1?'קובץ אחד':list.length+' קבצים'}{st.dur?' · '+fmtTime(st.dur,true):''}</span>
          <span className="ft-pct"><Bar pct={st.pct}/><small>{st.pct}%</small></span>
          {st.dur>0&&<span className="ft-line">{st.remain>0?'נשאר לתקן '+fmtTime(st.remain,true):'הכול נשמע'}</span>}
          <Due iso={st.due}/>
          <span className="ft-files">{list.slice(0,3).map(w=>w.name).join(' · ')}{list.length>3?' …':''}</span>
        </>:<span className="ft-line">אין קבצים פתוחים</span>}
      </button>);
  };
  return (
    <div className="wrap one">
      <div className="card">
        <h2>העבודות שלי</h2>
        <div className="row" style={{marginTop:0,marginBottom:12}}>
          <button className="btn btn-primary" onClick={()=>setAdding({folder:''})}>+ עבודה חדשה</button>
          <button className="btn btn-ghost" onClick={()=>setBulk({folder:''})} title="בוחרים כמה הקלטות (ותמלולים) בבת אחת, ונוצרת עבודה לכל אחת">+ כמה הקלטות בבת אחת</button>
          <button className="btn btn-ghost" onClick={()=>setEditF('new')}>+ תיקייה חדשה</button>
          {archived>0&&<span className="cnt">בארכיון: {archived} עבודות שהסתיימו</span>}
        </div>
        {editF==='new'&&<FolderForm settings={settings} onSave={v=>saveFolder('new',v)} onCancel={()=>setEditF(null)}/>}
        {err&&<p className="err">{/works/.test(err)?'טבלת העבודות עוד לא קיימת במסד. צריך להריץ את פקודת ה-SQL החדשה ב-Supabase.':err}</p>}
        {works===null?<p className="empty">טוענת...</p>:<>
          {busyT.length?<div className="ftiles">{busyT.map(tile)}</div>:<p className="empty">אין כרגע עבודות פתוחות.</p>}
          {idle.length>0&&<><h3 className="ft-sub">לקוחות בלי עבודה פתוחה</h3><div className="ftiles small">{idle.map(tile)}</div></>}
        </>}
        <p className="hint">תיקייה = לקוח. מספר ההזמנה, דף הייצוא, הדוברים והנוכחים מוגדרים בה פעם אחת ונשמרים לעבודה הבאה. האחוז מחושב לפי המקום שאליו הגעת בהקלטה.</p>
      </div>
    </div>
  );
}
