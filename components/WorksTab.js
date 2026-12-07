'use client';
import {useEffect,useMemo,useState} from 'react';
import {listWorks,createWork,deleteWork} from '../lib/db.js';
import {readTextFile} from '../lib/files.js';
import {parseLines} from '../lib/engine.js';
import {assignKnown} from '../lib/speakers.js';
import {processRaw,fmtTime,dateFromName,isoToHeb} from '../lib/doc.js';
import {canPick,pickAudio,audioDuration,saveHandle,mb} from '../lib/audio.js';

/* ---------- עבודה חדשה: קליטה ועיבוד ראשוני ---------- */
function NewWork({rules,settings,onCreated,onCancel}){
  const [raw,setRaw]=useState('');
  const [name,setName]=useState('');
  const [recDate,setRecDate]=useState('');
  const [order,setOrder]=useState('');
  const [audio,setAudio]=useState(null);   // {file, handle, duration}
  const [client,setClient]=useState([{name:'',gender:''},{name:'',gender:''}]);
  const [manual,setManual]=useState({});   // שינויים ידניים בשיוך: orig -> {name, gender}
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState('');

  function gotName(fname){
    const base=fname.replace(/\.[^.]+$/,'');
    if(!name)setName(base);
    if(!recDate){const d=dateFromName(fname);if(d)setRecDate(d);}
  }
  async function onAudio(file,handle){
    setAudio({file,handle,duration:null});gotName(file.name);
    const d=await audioDuration(file);
    setAudio({file,handle,duration:d});
  }
  async function openAudio(){
    try{
      if(canPick()){const r=await pickAudio();await onAudio(r.file,r.handle);}
      else document.getElementById('audioIn').click();
    }catch(e){if(e.name!=='AbortError')setErr(e.message);}
  }
  async function onRawFile(e){
    const f=e.target.files[0];e.target.value='';if(!f)return;
    setRaw(await readTextFile(f));if(!audio)gotName(f.name);
  }

  const auto=useMemo(()=>{
    if(!raw.trim())return [];
    try{return assignKnown(raw,client);}catch(e){return [];}
  },[raw,client]);
  const samples=useMemo(()=>{
    const s={};parseLines(raw).forEach(l=>{if(l.speaker&&!s[l.speaker]&&l.content.length>8)s[l.speaker]=l.content.slice(0,70);});return s;
  },[raw]);
  const rows=auto.map(r=>manual[r.orig]?{...r,...manual[r.orig],why:'',sure:true}:r);
  const names=client.filter(c=>c.name.trim());

  const setC=(i,patch)=>setClient(cs=>cs.map((c,j)=>j===i?{...c,...patch}:c));
  const pickName=(orig,val)=>{
    const c=names.find(x=>x.name.trim()===val);
    setManual(m=>({...m,[orig]:{name:val,gender:c?c.gender:(rows.find(r=>r.orig===orig)||{}).gender||''}}));
  };

  async function go(){
    if(!raw.trim()){setErr('צריך להדביק את הפלט של תוכנת התמלול.');return;}
    setBusy(true);setErr('');
    try{
      const year=recDate?recDate.slice(0,4):'';
      const res=processRaw({raw,rows,settings,rules,year});
      const meta={recDate,fDate:isoToHeb(recDate),fYear:year,fOrder:order.trim(),
        fLen:audio&&audio.duration?fmtTime(audio.duration,true):'',
        audioName:audio?audio.file.name:'',audioSize:audio?audio.file.size:0,duration:audio?audio.duration:null,
        client:names,mapping:rows.map(({orig,name,gender,count})=>({orig,name,gender,count})),
        report:res.report,foreign:res.foreign};
      const w=await createWork({name:name.trim()||'עבודה ללא שם',raw,baseline:res.baseline,html:res.html,speakers:res.speakers,meta});
      if(audio&&audio.handle)await saveHandle(w.id,audio.handle);
      onCreated(w,audio?audio.file:null);
    }catch(e){
      setErr(/works/.test(e.message)?'טבלת העבודות עוד לא קיימת במסד. צריך להריץ את פקודת ה-SQL החדשה ב-Supabase (ההוראות ב-README).':e.message);
    }
    setBusy(false);
  }

  return (
    <div className="wrap">
      <div className="col">
        <div className="card">
          <h2><span className="step">1</span> הפלט של תוכנת התמלול</h2>
          <textarea id="rawInput" value={raw} onChange={e=>setRaw(e.target.value)}
            placeholder={'מדביקים כאן את הפלט של Timeless, למשל:\nSpeaker 1: (0:00) : טקסט...\nSpeaker 2: (0:15) : טקסט...'}/>
          <div className="row"><label className="btn btn-ghost">פתיחת קובץ (TXT / Word)<input type="file" accept=".txt,.docx" hidden onChange={onRawFile}/></label></div>
        </div>
        <div className="card">
          <h2><span className="step">2</span> ההקלטה ופרטי העבודה</h2>
          <div className="row" style={{marginTop:0,marginBottom:12}}>
            <button className="btn btn-primary" onClick={openAudio}>פתיחת הקלטה</button>
            <input id="audioIn" type="file" accept="audio/*,video/*" hidden onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)onAudio(f,null);}}/>
            {audio&&<span className="hint" style={{margin:0}}><b>{audio.file.name}</b> · {mb(audio.file.size)} · {audio.duration?fmtTime(audio.duration,true):'בודקת אורך...'}</span>}
          </div>
          <p className="hint">ההקלטה נשארת במחשב שלך ומתנגנת בדפדפן. שם הקובץ ואורך ההקלטה נלקחים ממנה, וגם התאריך, אם הוא כתוב בשם הקובץ.</p>
          <div className="fields">
            <div><label>שם העבודה</label><input type="text" value={name} onChange={e=>setName(e.target.value)}/></div>
            <div><label>מספר הזמנה</label><input type="text" value={order} onChange={e=>setOrder(e.target.value)}/></div>
            <div><label>תאריך ההקלטה (גם שנה לתאריכים שנאמרו בלי שנה)</label><input type="date" value={recDate} onChange={e=>setRecDate(e.target.value)}/></div>
          </div>
        </div>
      </div>
      <div className="col">
        <div className="card">
          <h2><span className="step">3</span> הדוברים, כפי שקיבלת מהלקוח</h2>
          <p className="hint">כשהמערכת יודעת את השמות, היא רק צריכה לשייך: לפי הצגה עצמית, פנייה בשם, תואר ולשון זכר או נקבה. אפשר להשאיר ריק.</p>
          {client.map((c,i)=>(
            <div key={i} className="row" style={{marginTop:6}}>
              <input type="text" className="search" style={{flex:1,minWidth:150}} placeholder={'שם, למשל '+(i?'ירון':'אורית')} value={c.name}
                onChange={e=>setC(i,{name:e.target.value})}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setClient(cs=>[...cs,{name:'',gender:''}]);}}}/>
              <select value={c.gender} onChange={e=>setC(i,{gender:e.target.value})} className="search" style={{minWidth:90}}>
                <option value="">מין</option><option value="f">אישה</option><option value="m">גבר</option></select>
              {client.length>1&&<button className="btn btn-ghost btn-sm" onClick={()=>setClient(cs=>cs.filter((x,j)=>j!==i))}>✕</button>}
            </div>))}
          <div className="row"><button className="btn btn-ghost btn-sm" onClick={()=>setClient(cs=>[...cs,{name:'',gender:''}])}>+ דובר נוסף</button></div>
        </div>
        <div className="card">
          <h2><span className="step">4</span> שיוך הדוברים</h2>
          {!rows.length?<p className="empty">אחרי שתדביקי את הפלט, יופיעו כאן הדוברים שזוהו בו.</p>:
          <table><thead><tr><th>בפלט</th><th>מה נאמר</th><th>שם בתמליל</th><th>מין</th></tr></thead><tbody>
            {rows.map(r=>(
              <tr key={r.orig}>
                <td style={{whiteSpace:'nowrap'}}>{r.orig}<small className="cnt" style={{display:'block'}}>{r.count} שורות</small></td>
                <td className="ex" style={{maxWidth:200}}>{samples[r.orig]||''}</td>
                <td>
                  {names.length?
                    <select value={r.name} onChange={e=>pickName(r.orig,e.target.value)} className={r.name&&!manual[r.orig]?'suggested':''} style={{width:'100%'}}>
                      <option value="">{r.gender==='f'?'דוברת ללא שם':'דובר ללא שם'}</option>
                      {names.map(c=><option key={c.name} value={c.name.trim()}>{c.name.trim()}</option>)}
                    </select>
                    :<input type="text" value={r.name} placeholder="דובר ללא שם" onChange={e=>setManual(m=>({...m,[r.orig]:{name:e.target.value,gender:r.gender}}))}/>}
                  {r.why&&<small className="sp-ev">{r.sure?'':'כנראה: '}{r.why}</small>}
                </td>
                <td><select value={r.gender} onChange={e=>setManual(m=>({...m,[r.orig]:{name:r.name,gender:e.target.value}}))}>
                  <option value="">לא ידוע</option><option value="m">דובר</option><option value="f">דוברת</option></select></td>
              </tr>))}
          </tbody></table>}
          <div className="row">
            <button className="btn btn-run" onClick={go} disabled={busy}>{busy?'מעבדת...':'עיבוד ופתיחת מסך העבודה'}</button>
          </div>
          {onCancel&&<div className="row"><button className="btn btn-ghost btn-sm" onClick={onCancel}>חזרה לרשימת העבודות</button></div>}
          {err&&<p className="err">{err}</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------- רשימת העבודות ---------- */
export default function WorksTab({rules,settings,currentId,onOpen,onCreated}){
  const [works,setWorks]=useState(null);
  const [err,setErr]=useState('');
  const [adding,setAdding]=useState(false);
  const load=()=>listWorks().then(setWorks).catch(e=>{setWorks([]);setErr(e.message);});
  useEffect(()=>{load();},[]);

  if(adding||(works&&!works.length&&!err))return <NewWork rules={rules} settings={settings}
    onCancel={works&&works.length?()=>setAdding(false):null}
    onCreated={(w,file)=>{setAdding(false);onCreated(w,file);}}/>;

  async function del(w){
    if(!confirm(`למחוק את "${w.name}"? הזיכרון של המערכת לא נפגע.`))return;
    try{await deleteWork(w.id);load();}catch(e){setErr(e.message);}
  }
  return (
    <div className="wrap one">
      <div className="card">
        <h2>העבודות שלך</h2>
        <div className="row" style={{marginTop:0,marginBottom:12}}><button className="btn btn-primary" onClick={()=>setAdding(true)}>+ עבודה חדשה</button></div>
        {err&&<p className="err">{/works/.test(err)?'טבלת העבודות עוד לא קיימת במסד. צריך להריץ את פקודת ה-SQL החדשה ב-Supabase.':err}</p>}
        {works===null?<p className="empty">טוענת...</p>:
        <table><thead><tr><th>שם</th><th>תאריך ההקלטה</th><th>אורך</th><th>עודכן</th><th>מצב</th><th></th></tr></thead><tbody>
          {works.map(w=>(
            <tr key={w.id} style={w.id===currentId?{background:'#f5f8fb'}:null}>
              <td><b style={{fontWeight:500}}>{w.name}</b></td>
              <td className="cnt">{(w.meta&&w.meta.fDate)||''}</td>
              <td className="cnt">{(w.meta&&w.meta.fLen)||''}</td>
              <td className="cnt">{new Date(w.updated_at).toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'})}</td>
              <td>{w.status==='done'?<span className="badge b-auto">הסתיים</span>:<span className="badge b-flag">בעבודה</span>}</td>
              <td style={{whiteSpace:'nowrap'}}>
                <button className="btn btn-primary btn-sm" onClick={()=>onOpen(w.id,'work')}>מסך עבודה</button>{' '}
                <button className="btn btn-ghost btn-sm" onClick={()=>onOpen(w.id,'fix')}>סקירה וייצוא</button>{' '}
                <button className="btn btn-danger btn-sm" onClick={()=>del(w)}>מחיקה</button>
              </td>
            </tr>))}
        </tbody></table>}
      </div>
    </div>
  );
}
