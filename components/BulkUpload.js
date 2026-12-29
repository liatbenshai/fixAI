'use client';
import {useState} from 'react';
import {createWork} from '../lib/db.js';
import {readTextFile} from '../lib/files.js';
import {assignKnown} from '../lib/speakers.js';
import {dateFromName,timeFromName,fmtTime} from '../lib/doc.js';
import {foldersOf,baseName,missingClientJob} from '../lib/folders.js';
import {canPick,pickAudioMany,audioDuration,saveHandle,mb} from '../lib/audio.js';
import {scratchWork,processedWork} from '../lib/newWorkBuild.js';

/* העלאת כמה הקלטות בבת אחת לתיקייה. לכל הקלטה נוצרת עבודה שמחכה בתיקייה, ופותחים אותה כשמגיעים אליה.
   תמליל (Timeless) מתאים להקלטה לפי שם הקובץ; בלי תמליל העבודה נפתחת ריקה לתמלול מההתחלה.
   העיבוד זהה לעבודה חדשה רגילה (processedWork / scratchWork), קובץ אחרי קובץ. */
const norm=n=>baseName(n).toLowerCase().replace(/[\s_\-.]+/g,'');
const natural=(a,b)=>a.localeCompare(b,'he',{numeric:true});

// זיווג תמלולים להקלטות: לפי שם, ומה שנשאר לפי הסדר אם הכמויות שוות
function autoPair(auds,txts){
  const used=new Set(),pair=auds.map(()=>-1);
  auds.forEach((a,i)=>{
    const j=txts.findIndex((t,k)=>!used.has(k)&&(norm(t.name)===norm(a.file.name)||norm(t.name).includes(norm(a.file.name))||norm(a.file.name).includes(norm(t.name))));
    if(j>=0){pair[i]=j;used.add(j);}
  });
  const fa=pair.map((p,i)=>p<0?i:-1).filter(i=>i>=0),ft=txts.map((t,k)=>used.has(k)?-1:k).filter(k=>k>=0);
  if(fa.length&&fa.length===ft.length){
    fa.sort((x,y)=>natural(auds[x].file.name,auds[y].file.name));ft.sort((x,y)=>natural(txts[x].name,txts[y].name));
    fa.forEach((i,n)=>{pair[i]=ft[n];});
  }
  return pair;
}

export default function BulkUpload({rules,settings,folderId,onDone,onCancel}){
  const folders=foldersOf(settings);
  const [folder,setFolder]=useState(folderId||'');
  const [jobNo,setJobNo]=useState('');
  const [auds,setAuds]=useState([]);     // [{file,handle,duration}]
  const [txts,setTxts]=useState([]);     // [{name,text}]
  const [pair,setPair]=useState([]);
  const [busy,setBusy]=useState(false);
  const [state,setState]=useState({});   // index -> 'מעבדת...' | 'נוצרה' | שגיאה
  const [err,setErr]=useState('');
  const fo=folders.find(f=>f.id===folder)||null;

  async function addAudio(items){
    const next=[...auds,...items.filter(it=>!auds.some(a=>a.file.name===it.file.name&&a.file.size===it.file.size))];
    setAuds(next);setPair(autoPair(next,txts));
    for(const it of items){const d=await audioDuration(it.file);setAuds(cur=>cur.map(a=>a.file===it.file?{...a,duration:d}:a));}
  }
  async function pickAud(){
    try{
      if(canPick())await addAudio(await pickAudioMany());
      else document.getElementById('bulkAudio').click();
    }catch(e){if(e.name!=='AbortError')setErr(e.message);}
  }
  async function pickTxt(e){
    const fs=[...e.target.files];e.target.value='';
    const add=[];for(const f of fs)add.push({name:f.name,text:await readTextFile(f)});
    const next=[...txts,...add];setTxts(next);setPair(autoPair(auds,next));
  }
  const rm=i=>{const na=auds.filter((_,j)=>j!==i);setAuds(na);setPair(autoPair(na,txts));};

  async function run(){
    if(!auds.length)return;
    const miss=missingClientJob(folder,jobNo);if(miss){setErr(miss);return;}
    setBusy(true);setErr('');setState({});
    let ok=0;
    for(let i=0;i<auds.length;i++){
      const a=auds[i],t=pair[i]>=0?txts[pair[i]]:null;
      setState(s=>({...s,[i]:'מעבדת...'}));
      try{
        const recDate=dateFromName(a.file.name)||'',recTime=timeFromName(a.file.name)||'';
        const year=recDate?recDate.slice(0,4):'';
        const p={names:[],rows:[],raw:t?t.text:'',settings,rules,useRole:!!(fo&&fo.roleLabels),meeting:!!(fo&&fo.kind==='meeting'),
          recDate,recTime,fo,order:'',folder,audio:{file:a.file,duration:a.duration},wVars:{},rng:['',''],
          ctxMeta:fo&&fo.ctxType?{type:fo.ctxType,notes:''}:undefined,smartSum:null,name:baseName(a.file.name),jobNo:jobNo.trim()};
        let w;
        if(t){p.rows=assignKnown(t.text,[]);w=await createWork(await processedWork(p,year));}
        else w=await createWork(scratchWork(p,year));
        if(a.handle)await saveHandle(w.id,a.handle);
        ok++;setState(s=>({...s,[i]:'✓ נוצרה'}));
      }catch(e){setState(s=>({...s,[i]:'לא נוצרה: '+e.message}));}
    }
    setBusy(false);
    if(ok===auds.length)onDone();
    else setErr(`נוצרו ${ok} מתוך ${auds.length}. מי שלא נוצרה מסומנת בטבלה; אפשר לנסות שוב רק אותה דרך "עבודה חדשה".`);
  }

  return (
    <div className="wrap one"><div className="card">
      <h2>כמה הקלטות בבת אחת</h2>
      <p className="hint">בוחרים כמה הקלטות (ואם יש, גם את התמלולים של Timeless: TXT או Word). לכל הקלטה נוצרת עבודה בתיקייה, והיא מחכה שם עד שפותחים אותה. תמליל מותאם להקלטה לפי שם הקובץ, אפשר לשנות בטבלה. התאריך והשעה נלקחים משם הקובץ. הדוברים, הנוכחים ופרטי הדף משלימים בכל עבודה כשפותחים אותה.</p>
      <div className="fields"><div><label>לקוח (תיקייה) *</label><select value={folder} disabled={busy} onChange={e=>setFolder(e.target.value)}>
        <option value="" disabled>בחרי לקוח...</option>{folders.map(f=><option key={f.id} value={f.id}>{f.name}{f.order?' · '+f.order:''}</option>)}</select></div>
        <div><label>מספר עבודה *</label><input type="text" value={jobNo} disabled={busy} onChange={e=>setJobNo(e.target.value)} placeholder="למשל 4512"/></div></div>
      <div className="row">
        <button className="btn btn-primary" disabled={busy} onClick={pickAud}>בחירת הקלטות</button>
        <input id="bulkAudio" type="file" multiple accept="audio/*,video/*" hidden onChange={e=>{const fs=[...e.target.files];e.target.value='';addAudio(fs.map(file=>({file,handle:null})));}}/>
        <label className="btn btn-ghost">בחירת תמלולים (TXT / Word)<input type="file" multiple accept=".txt,.docx" hidden disabled={busy} onChange={pickTxt}/></label>
        {txts.length>0&&<span className="cnt">{txts.length} תמלולים</span>}
      </div>
      {auds.length>0&&<table><thead><tr><th>הקלטה</th><th>אורך</th><th>תאריך ושעה</th><th>תמליל</th><th></th></tr></thead><tbody>
        {auds.map((a,i)=>(<tr key={a.file.name+a.file.size}>
          <td>{a.file.name}<small className="cnt" style={{display:'block'}}>{mb(a.file.size)}</small></td>
          <td className="cnt">{a.duration?fmtTime(a.duration,true):'...'}</td>
          <td className="cnt">{[dateFromName(a.file.name),timeFromName(a.file.name)].filter(Boolean).join(' ')||'—'}</td>
          <td><select value={pair[i]>=0?pair[i]:''} disabled={busy} onChange={e=>setPair(pr=>pr.map((x,j)=>j===i?(e.target.value===''?-1:+e.target.value):x))}>
            <option value="">בלי תמליל (תמלול מההתחלה)</option>{txts.map((t,k)=><option key={k} value={k}>{t.name}</option>)}</select></td>
          <td className="cnt">{state[i]||(!busy&&<button className="btn btn-ghost btn-sm" onClick={()=>rm(i)}>✕</button>)}</td></tr>))}
      </tbody></table>}
      <div className="row">
        <button className="btn btn-run" disabled={busy||!auds.length} onClick={run}>{busy?'מעבדת, אפשר להישאר בעמוד...':`יצירת ${auds.length||''} עבודות בתיקייה`}</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onCancel}>חזרה</button>
      </div>
      {err&&<p className="err">{err}</p>}
    </div></div>
  );
}
