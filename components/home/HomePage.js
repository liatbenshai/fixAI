'use client';
/* עמוד הבית: התיקיות של העבודות הפעילות, כמו תיקיות במחשב. לכל תיקייה: כמה קבצים, אורך, אחוז ביצוע ותאריך יעד.
   לחיצה על תיקייה פותחת את הקבצים שבה. עבודה שהסתיימה עוברת לארכיון. */
import {useEffect,useState} from 'react';
import {listWorks,deleteWork,updateWork,createWork} from '../../lib/db.js';
import {fmtTime} from '../../lib/doc.js';
import {foldersOf,newFolderId,isRegular} from '../../lib/folders.js';
import {listTemplates} from '../../lib/templates.js';
import {isDone,workPct,remainSec,folderStats,dueInfo,workSecOf,fmtWork,workRatio} from '../../lib/progress.js';
import {finishWork,purgeOld} from '../../lib/finish.js';
import {NewWork,FolderForm,folderSummary} from '../NewWork.js';
import BulkUpload from '../BulkUpload.js';
import {jobNoOf,isPending,pendingWork,groupByJob,matchJob,jobNosOf} from '../../lib/jobs.js';

const NONE='none';

function Bar({pct}){return <div className="pbar" title={pct==null?'':pct+'%'}><i style={{width:(pct||0)+'%'}}/></div>;}
function Ring({pct,cls}){const p=pct||0;return <svg className={'ring '+cls} width="70" height="70" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" className="rg-bg"/><circle cx="18" cy="18" r="15" className="rg-fg" strokeDasharray={(p*94.2/100)+' 94.2'} transform="rotate(-90 18 18)"/><text x="18" y="21.5" textAnchor="middle">{p}%</text></svg>;}
function Due({iso}){const d=dueInfo(iso);if(!d)return null;return <span className={'due '+d.cls}>יעד {d.date} · {d.txt}</span>;}

export default function HomePage({rules,settings,setSettings,refreshRules,currentId,onOpen,onCreated,onMoved,onRenamed,onGone}){
  const [works,setWorks]=useState(null);
  const [err,setErr]=useState('');const [msg,setMsg]=useState('');
  const [adding,setAdding]=useState(null);   // null, או {folder}
  const [bulk,setBulk]=useState(null);       // null, או {folder}: העלאת כמה הקלטות
  const [editF,setEditF]=useState(null);     // 'new' או id של תיקייה
  const [open,setOpen]=useState(null);       // התיקייה הפתוחה (id או NONE)
  const [busy,setBusy]=useState('');
  const [pj,setPj]=useState(null);          // טופס עבודה ממתינה: {jobNo,name,due}
  const [q,setQ]=useState('');              // חיפוש מספר עבודה בתיקייה
  const [showDone,setShowDone]=useState(false);
  const [pick,setPick]=useState(false);   // חלונית בחירת הלקוחות שמוצגים בבית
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
    folderId={adding&&adding.folder} pending={adding&&adding.pending}
    jobNos={jobNosOf((works||[]).filter(w=>adding&&adding.folder&&w.meta&&w.meta.folder===adding.folder))}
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
    if(id==='new'){
      // תיקייה חדשה בלי עבודות לא מוצגת, ולכן ממשיכים ישר להכנסת הקבצים הראשונים אליה
      const nid=newFolderId();
      setSettings({folders:[...folders,{id:nid,...v}]});
      setEditF(null);setAdding({folder:nid});return;
    }
    setSettings({folders:folders.map(f=>f.id===id?{...f,...v}:f)});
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
  // עבודה ממתינה: נפתחת בלחיצה אחת בתוך התיקייה, ומופיעה בה עד שמעלים לה תמלול
  async function addPending(f){
    if(!pj||!pj.jobNo.trim()){setErr('כתבי מספר עבודה. אין עבודה בלי מספר.');return;}
    setErr('');
    try{const w=await createWork(pendingWork(f,pj));setWorks(ws=>[w,...ws]);setPj(null);setMsg(`"${w.name}" נוספה לתיקייה וממתינה לתמלול.`);}
    catch(e){setErr(e.message);}
  }

  /* ---------- תיקייה פתוחה: הקבצים שבה ---------- */
  if(open&&(open===NONE||folders.some(x=>x.id===open))){
    const f=open===NONE?null:folders.find(x=>x.id===open);
    const list=inFolder(f);const st=folderStats(list,f);
    const doneList=(works||[]).filter(w=>isDone(w)&&(f?(w.meta&&w.meta.folder===f.id):!(w.meta&&w.meta.folder&&folders.some(x=>x.id===w.meta.folder))));
    const shown=(showDone?[...list,...doneList]:list).filter(w=>matchJob(w,q));
    const groups=groupByJob(shown);
    const jobNos=jobNosOf([...list,...doneList]);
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
            <button className="btn btn-primary btn-sm" onClick={()=>setAdding({folder:f?f.id:''})}>+ עבודה חדשה</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPj(pj?null:{jobNo:'',name:'',due:''})} title="עבודה שעוד אין לה תמלול AI: מופיעה בתיקייה עד שמעלים את התמלול">⏳ תת תיקייה חדשה: מספר עבודה (בלי תמלול עדיין)</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setBulk({folder:f?f.id:''})} title="בוחרים כמה הקלטות (ותמלולים) בבת אחת, ונוצרת עבודה לכל אחת">+ כמה הקלטות בבת אחת</button>
            {f&&editF!==f.id&&<button className="btn btn-ghost btn-sm" onClick={()=>setEditF(f.id)}>עריכת התיקייה</button>}
            {list.length>1&&<button className="btn btn-ok btn-sm" onClick={()=>finish(list,'כל העבודות בתיקייה')}>✓ כל התיקייה הסתיימה</button>}
            {f&&<button className="btn btn-danger btn-sm" onClick={()=>delFolder(f)}>מחיקת התיקייה</button>}
          </div>
          {pj&&<div className="row folder-form" style={{marginTop:0}}>
            <input className="search" style={{flex:1,minWidth:120}} placeholder="מספר עבודה *" value={pj.jobNo} autoFocus onChange={e=>setPj({...pj,jobNo:e.target.value})}
              onKeyDown={e=>{if(e.key==='Enter')addPending(f);}}/>
            <input className="search" style={{flex:2,minWidth:160}} placeholder="שם (לא חובה)" value={pj.name} onChange={e=>setPj({...pj,name:e.target.value})}
              onKeyDown={e=>{if(e.key==='Enter')addPending(f);}}/>
            <label className="due-in">יעד <input type="date" value={pj.due} onChange={e=>setPj({...pj,due:e.target.value})}/></label>
            <button className="btn btn-primary btn-sm" onClick={()=>addPending(f)}>הוספה</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPj(null)}>ביטול</button>
          </div>}
          {msg&&<p className="hint" style={{color:'var(--primary-dark)'}}>{msg}</p>}
          {err&&<p className="err">{err}</p>}
          <datalist id="jobNosAll">{jobNos.map(j=><option key={j} value={j}/>)}</datalist>
          {(list.length>0||doneList.length>0)&&<div className="row" style={{marginTop:0,marginBottom:8}}>
            <input className="search" style={{maxWidth:220}} placeholder="חיפוש לפי מספר עבודה או שם" value={q} onChange={e=>setQ(e.target.value)}/>
            {doneList.length>0&&<label className="due-in"><input type="checkbox" checked={showDone} onChange={e=>setShowDone(e.target.checked)}/> גם עבודות שהסתיימו ({doneList.length}, נשמרות 30 יום)</label>}
          </div>}
          {!shown.length?<p className="empty">{q?'לא נמצאה עבודה כזו בתיקייה.':'אין כרגע קבצים פתוחים בתיקייה.'}</p>:
          <table className="fv-table"><thead><tr><th>שם</th><th>אורך</th><th>ביצוע</th><th>נשאר לתקן</th><th>זמן עבודה</th><th>יעד</th><th>עודכן</th><th></th></tr></thead><tbody>
            {groups.map(g=>[
              <tr key={'job'+g.jobNo} className="job-head"><td colSpan={8} style={{background:'#f1f6ee',fontWeight:700}}>{g.jobNo?'📁 עבודה '+g.jobNo:'📁 בלי מספר עבודה'} <small className="cnt">· {g.works.length===1?'קובץ אחד':g.works.length+' קבצים'}</small></td></tr>,
              ...g.works.map(w=>{const p=workPct(w);const m=w.meta||{};const pend=isPending(w);return pend?(
              <tr key={w.id}>
                <td colSpan={7}><b style={{fontWeight:500}}>⏳ {w.name}</b> <small className="cnt">ממתינה לתמלול AI{m.due?' · יעד '+dueInfo(m.due).date:''}</small></td>
                <td style={{whiteSpace:'nowrap'}}>
                  <button className="btn btn-primary btn-sm" onClick={()=>setAdding({folder:f?f.id:'',pending:w})}>העלאת תמלול</button>{' '}
                  <button className="btn btn-ghost btn-sm" onClick={()=>rename(w)}>שינוי שם</button>{' '}
                  <button className="btn btn-danger btn-sm" onClick={()=>del(w)}>מחיקה</button>
                </td>
              </tr>):(
              <tr key={w.id} className={w.id===currentId?'cur':''}>
                <td><b style={{fontWeight:500}}>{w.name}</b>{!jobNoOf(w)&&<input className="search" style={{display:'block',maxWidth:130,marginTop:3}} placeholder="הוסיפי מספר עבודה" list="jobNosAll" onKeyDown={e=>{if(e.key==='Enter')e.target.blur();}} onBlur={e=>{const v=e.target.value.trim();if(v)setMeta(w,{jobNo:v});}}/>}{m.audioName&&<small className="cnt" style={{display:'block'}}>{m.audioName}</small>}</td>
                <td className="cnt">{m.fLen||''}</td>
                <td className="pct-cell"><Bar pct={p}/><small>{p==null?'—':p+'%'}</small></td>
                <td className="cnt">{remainSec(w)==null?'—':fmtTime(remainSec(w),true)}</td>
                <td className="cnt" title="זמן עבודה בפועל מול אורך ההקלטה">{workSecOf(w)?fmtWork(workSecOf(w)):''}{workRatio(w)!=null&&<small style={{display:'block'}}>פי {workRatio(w)} מהאורך</small>}</td>
                <td><input type="date" className="due-date" value={m.due||''} onChange={e=>setMeta(w,{due:e.target.value})} title="תאריך יעד לקובץ"/></td>
                <td className="cnt">{new Date(w.updated_at).toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'})}</td>
                <td style={{whiteSpace:'nowrap'}}>
                  <button className="btn btn-primary btn-sm" onClick={()=>onOpen(w.id,'work')} title={m.lastPos&&m.lastPos.t?'חוזר למקום שבו עצרת':''}>{m.lastPos&&m.lastPos.t?'המשך משם ('+fmtTime(m.lastPos.t,true)+')':'מסך עבודה'}</button>{' '}
                  <button className="btn btn-ghost btn-sm" onClick={()=>onOpen(w.id,'export')}>ייצוא</button>{' '}
                  {!isDone(w)&&<button className="btn btn-ok btn-sm" disabled={!!busy} onClick={()=>finish([w],'העבודה')}>{busy===w.id?'לומדת...':'✓ הסתיימה'}</button>}{' '}
                  {folders.length>0&&<select className="mv" value={m.folder||''} onChange={e=>move(w,e.target.value)} title="העברה לתיקייה">
                    <option value="">בלי תיקייה</option>{folders.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}{' '}
                  <button className="btn btn-ghost btn-sm" onClick={()=>rename(w)}>שינוי שם</button>{' '}
                  <button className="btn btn-danger btn-sm" onClick={()=>del(w)}>מחיקה</button>
                </td>
              </tr>);})])}
          </tbody></table>}
        </div>
      </div>
    );
  }

  /* ---------- כל התיקיות: רק תיקיות עם עבודה פעילה. בצד: התבניות, לפתיחת עבודה חדשה ---------- */
  // בחירת ליאת: אילו לקוחות מופיעים בבית (folder.hideHome / settings.hideHomeNone). ברירת מחדל: כולם
  const hiddenOf=f=>f?!!f.hideHome:!!settings.hideHomeNone;
  const allTiles=[...folders.map(f=>({f,list:inFolder(f)})),{f:null,list:inFolder(null)}].filter(t=>t.list.length);
  const hiddenN=allTiles.filter(t=>hiddenOf(t.f)).length;
  const tiles=allTiles.filter(t=>!hiddenOf(t.f));
  const toggleHome=f=>{if(f)setSettings({folders:folders.map(x=>x.id===f.id?{...x,hideHome:!x.hideHome}:x)});else setSettings({hideHomeNone:!settings.hideHomeNone});};
  const busyT=tiles.sort((a,b)=>{
    const da=folderStats(a.list,a.f).due||'9',db=folderStats(b.list,b.f).due||'9';return da<db?-1:da>db?1:0;});
  const stats=busyT.map(t=>folderStats(t.list,t.f));
  const lateN=stats.filter(s=>s.due&&dueInfo(s.due).days<0).length;
  const soonN=stats.filter(s=>s.due&&dueInfo(s.due).days>=0&&dueInfo(s.due).days<=2).length;
  const remainAll=stats.reduce((a,s)=>a+s.remain,0);
  const flagsAll=stats.reduce((a,s)=>a+s.flags,0);
  // תבנית -> התיקייה הראשונה שמשתמשת בה (כך העבודה החדשה מקבלת את ההגדרות של הלקוח)
  const regulars=folders.filter(f=>isRegular(f)&&!f.hideHome);
  const tile=({f,list},i)=>{
    const st=stats[busyT.findIndex(t=>t.f===f)];const key=f?f.id:NONE;
    const d=dueInfo(st.due);const cls=d?d.cls:'';
    return (
      <button key={key} className={'hcard '+cls} onClick={()=>setOpen(key)}>
        <span className="hc-top">
          <span><b className="hc-name">📂 {f?f.name:'בלי תיקייה'}</b>
            <small>{list.length===1?'קובץ אחד':list.length+' קבצים'}{st.dur?' · '+fmtTime(st.dur,true):''}</small></span>
          <Ring pct={st.pct} cls={cls}/>
        </span>
        <span className={'hc-due '+cls}><b>{d?d.txt:'ללא יעד'}</b><small>{d?'יעד '+d.date:'אפשר להגדיר בתיקייה'}</small></span>
        <span className="hc-m">
          <span><b>{st.dur>0?(st.remain>0?fmtTime(st.remain,true):'הכול נשמע'):'—'}</b><small>נשאר לתקן</small></span>
          <span className={st.flags?'fl':''}><b>{st.flags}</b><small>סימונים פתוחים</small></span>
        </span>
        <span className="hc-files">{list.slice(0,3).map(w=>w.name).join(' · ')}{list.length>3?' …':''}</span>
      </button>);
  };
  return (
    <div className="wrap one home2">
      <div className="card home-main">
        <h2>העבודות שלי</h2>
        <div className="row" style={{marginTop:0,marginBottom:12}}>
          <button className="btn btn-primary" onClick={()=>setAdding({folder:''})}>+ עבודה חדשה</button>
          <button className="btn btn-ghost" onClick={()=>setBulk({folder:''})} title="בוחרים כמה הקלטות (ותמלולים) בבת אחת, ונוצרת עבודה לכל אחת">+ כמה הקלטות בבת אחת</button>
          <button className="btn btn-ghost" onClick={()=>setEditF('new')}>+ תיקייה חדשה</button>
          <button className="btn btn-ghost" onClick={()=>setPick(v=>!v)} title="לבחור אילו לקוחות מופיעים בעמוד הבית">⚙ בחירת לקוחות בבית{hiddenN?` (${hiddenN} מוסתרים)`:''}</button>
          {archived>0&&<span className="cnt">בארכיון: {archived} עבודות שהסתיימו</span>}
        </div>
        {editF==='new'&&<FolderForm settings={settings} onSave={v=>saveFolder('new',v)} onCancel={()=>setEditF(null)}/>}
        {pick&&<div className="card" style={{background:'#f7faf4',marginBottom:12}}>
          <b>אילו לקוחות יופיעו בעמוד הבית?</b>
          <small className="hint" style={{display:'block'}}>לקוח שלא מסומן לא יוצג כאן, גם כשיש לו עבודה פעילה. העבודות שלו לא נמחקות, והוא תמיד זמין בדף "לקוחות" ובארכיון. לקוחות בלי עבודה פעילה לא מוצגים בכל מקרה.</small>
          <div style={{display:'flex',flexWrap:'wrap',gap:'6px 18px',marginTop:8}}>
            {[...folders,null].map(f=><label key={f?f.id:NONE} style={{display:'flex',gap:6,alignItems:'center'}}>
              <input type="checkbox" checked={!hiddenOf(f)} onChange={()=>toggleHome(f)}/>
              {f?f.name:'עבודות בלי תיקייה'}{f&&isRegular(f)?' (קבוע)':''}</label>)}
          </div>
          <div className="row" style={{marginTop:8}}>
            <button className="btn btn-ghost btn-sm" onClick={()=>setSettings({folders:folders.map(f=>({...f,hideHome:!isRegular(f)})),hideHomeNone:true})}>רק הלקוחות הקבועים</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setSettings({folders:folders.map(f=>({...f,hideHome:false})),hideHomeNone:false})}>הצגת כולם</button>
          </div>
        </div>}
        {err&&<p className="err">{/works/.test(err)?'טבלת העבודות עוד לא קיימת במסד. צריך להריץ את פקודת ה-SQL החדשה ב-Supabase.':err}</p>}
        {works===null?<p className="empty">טוענת...</p>:<>
          <div className="hsum">
            <div className={lateN?'late':''}><b>{lateN}</b><span>באיחור</span></div>
            <div><b>{soonN}</b><span>קרוב (עד יומיים)</span></div>
            <div><b>{fmtTime(remainAll,true)}</b><span>נשאר לתקן בסך הכול</span></div>
            <div><b>{flagsAll}</b><span>סימונים פתוחים</span></div>
          </div>
          {busyT.length?<div className="hcards">{busyT.map(tile)}</div>:<p className="empty">אין כרגע עבודות פתוחות. אפשר לפתוח עבודה אצל אחד הלקוחות הקבועים בצד.</p>}
        </>}
        <p className="hint">תיקייה = לקוח, והיא מופיעה כאן רק כשיש בה עבודה פעילה. מספר ההזמנה, דף הייצוא, הדוברים והנוכחים מוגדרים בה פעם אחת ונשמרים לעבודה הבאה. האחוז מחושב לפי המקום שאליו הגעת בהקלטה.</p>
      </div>
      <aside className="card home-tpl">
        <h3>הלקוחות הקבועים</h3>
        <small className="hint">לקוחות עם דף ייצוא משלהם. לחיצה על השם פותחת את התיקייה (מספרי העבודות), ו"+ עבודה" פותחת עבודה חדשה אצלו</small>
        {regulars.length?regulars.map(f=>{const act=inFolder(f);const n=act.filter(isPending).length;const jn=jobNosOf(act);return (
          <div key={f.id} className="tpl-item">
            <div style={{display:'flex',alignItems:'center',gap:6}}>
              <button className="btn btn-ghost btn-sm" style={{flex:1,textAlign:'start'}} onClick={()=>{setQ('');setOpen(f.id);}} title="פתיחת התיקייה: העבודות לפי מספר עבודה">📂 {f.name}{n?` · ⏳ ${n}`:''}</button>
              <button className="btn btn-primary btn-sm" onClick={()=>setAdding({folder:f.id})}>+ עבודה</button>
            </div>
            {jn.length>0&&<div style={{display:'flex',flexWrap:'wrap',gap:4,margin:'4px 6px 6px'}}>
              {jn.slice(0,8).map(j=><button key={j} className="btn btn-ghost btn-sm" style={{padding:'1px 8px'}} onClick={()=>{setQ(j);setOpen(f.id);}} title="פתיחת מספר העבודה הזה">#{j}</button>)}
              {jn.length>8&&<small className="cnt">+{jn.length-8}</small>}
            </div>}
          </div>);})
          :<p className="hint">עוד אין לקוחות קבועים. כשמעלים דף ייצוא חדש בהגדרות, נוצרת אוטומטית תיקייה ללקוח.</p>}
      </aside>
    </div>
  );
}
