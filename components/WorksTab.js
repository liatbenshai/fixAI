'use client';
import {useEffect,useMemo,useState} from 'react';
import {listWorks,createWork,deleteWork,updateWork} from '../lib/db.js';
import {readTextFile} from '../lib/files.js';
import {parseLines} from '../lib/engine.js';
import {assignKnown} from '../lib/speakers.js';
import {processRaw,fmtTime,dateFromName,isoToHeb,withCodes} from '../lib/doc.js';
import {foldersOf,newFolderId,baseName,rememberLists} from '../lib/folders.js';
import {listTemplates} from '../lib/templates.js';
import FieldsForm,{useTemplateFields} from './FieldsForm.js';
import {canPick,pickAudio,audioDuration,saveHandle,mb} from '../lib/audio.js';
import {parseFull,shortOf} from '../lib/names.js';

/* ---------- עבודה חדשה: קליטה ועיבוד ראשוני ---------- */
// בישיבה: "מר ירון סלמן- חבר מועצה" -> {name:'ירון סלמן', full:'מר ירון סלמן, חבר מועצה', gender:'m'}
const F_TITLE=/^(גב['׳]|גברת|הגב['׳])$/,M_TITLE=/^(מר|הרב|אדון)$/;
function personOf(line){
  let t=String(line||'').replace(/[\u200e\u200f]/g,'').replace(/^[\s\-–•·*\d.)]+/,'').trim();
  if(!t)return null;
  t=t.replace(/\s*\t+\s*/g,' ').replace(/\s+[-–—]\s*|\s*[-–—]\s+/,', ').replace(/\s+/g,' ').trim();
  const f=parseFull(t);if(!f)return null;
  const title=(f.title||'').split(' ')[0]||'';
  const g=F_TITLE.test(title)?'f':M_TITLE.test(title)?'m':(/(ית|ת)$/.test((f.role||'').split(/[\s,]/)[0]||'')&&f.role?'f':'');
  return {name:[f.first,f.last].filter(Boolean).join(' '),full:t,gender:g};
}
function NewWork({rules,settings,setSettings,folderId,onCreated,onCancel}){
  const folders=foldersOf(settings);
  const [folder,setFolder]=useState(folderId||'');
  const fo=folders.find(f=>f.id===folder)||null;
  const [nwTpls,setNwTpls]=useState([]);
  useEffect(()=>{listTemplates().then(setNwTpls).catch(()=>{});},[]);
  // השדות של דף הייצוא שממלאים לכל ישיבה (חסרים, מספר ישיבה...). מה שקבוע ללקוח נשאר בתיקייה
  const tplId=(fo&&fo.template)||settings.defaultTemplate||null;
  const nwFields=useTemplateFields(settings,tplId).filter(f=>!f.main);
  const [wVars,setWVars]=useState({});
  const [raw,setRaw]=useState('');
  const [name,setName]=useState('');
  const [recDate,setRecDate]=useState('');
  const [order,setOrder]=useState('');
  const [audio,setAudio]=useState(null);   // {file, handle, duration}
  const [client,setClient]=useState(()=>{const f=folders.find(x=>x.id===folderId);return f&&f.client&&f.client.length?f.client.map(c=>({...c})):[{name:'',gender:''},{name:'',gender:''}];});
  function newFolder(){
    const n=prompt('שם התיקייה (למשל שם הלקוח):');if(!n||!n.trim())return;
    const o=prompt('מספר הזמנה לכל הקבצים בתיקייה (אפשר להשאיר ריק):')||'';
    const f={id:newFolderId(),name:n.trim(),order:o.trim()};
    setSettings({folders:[...folders,f]});setFolder(f.id);
  }
  // בחירת תיקייה ממלאת את הדוברים של הלקוח ששמורים בה
  function chooseFolder(id){
    setFolder(id);const f=folders.find(x=>x.id===id);
    if(f&&f.client&&f.client.length&&!client.some(c=>c.name.trim()))setClient(f.client.map(c=>({...c})));
  }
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
  // ישיבה: שם מלא ותפקיד לכל משתתף. השם לזיהוי נגזר ממנו, והמין מהתואר (מר, גב')
  const meeting=!!(fo&&fo.kind==='meeting');
  const setFullC=(i,v)=>setClient(cs=>cs.map((c,j)=>{
    if(j!==i)return c;const p=personOf(v);
    const auto=!c.name.trim()||c.autoName;
    return {...c,full:v,...(p&&auto?{name:p.name,autoName:true}:{}),...(p&&p.gender&&!c.gender?{gender:p.gender}:{})};
  }));
  const [paste,setPaste]=useState(null);
  function addPasted(){
    const list=String(paste||'').split(/\n/).map(personOf).filter(Boolean);
    if(list.length)setClient(cs=>[...cs.filter(c=>c.name.trim()||(c.full||'').trim()),...list.filter(p=>!cs.some(c=>c.name.trim()===p.name)).map(p=>meeting?{...p,autoName:true}:{name:p.name,gender:p.gender})]);
    setPaste(null);
  }
  const pickName=(orig,val)=>{
    const c=names.find(x=>x.name.trim()===val);
    setManual(m=>({...m,[orig]:{name:val,gender:c?c.gender:(rows.find(r=>r.orig===orig)||{}).gender||''}}));
  };

  // הדוברים של הלקוח ורשימות האנשים (נוכחים, משתתפים...) נשמרים בתיקייה לעבודה הבאה
  function saveFolder(){
    if(!fo)return;
    const lists=rememberLists(settings,fo.id,wVars,nwFields);
    const base=lists?lists.folders:folders;
    if(!names.length&&!lists)return;
    setSettings({folders:base.map(f=>f.id===fo.id?{...f,...(names.length?{client:names}:{})}:f)});
  }
  // תמלול מההתחלה: בלי פלט של תוכנה, רק הקלטה. נפתח מסך עבודה עם פסקה ריקה, והדוברים מהשלב השני מוכנים עם קודים
  async function goScratch(year){
    const speakers=withCodes(names.map(c=>{
      const full=meeting&&(c.full||'').trim()?c.full.trim():'';
      return {name:full?(shortOf(full)||c.name.trim()):c.name.trim(),gender:c.gender||'',...(full?{full}:{})};
    }));
    const meta={recDate,fDate:isoToHeb(recDate),fYear:year,fOrder:fo?'':order.trim(),folder:folder||undefined,
      fName:baseName(audio.file.name),fLen:audio.duration?fmtTime(audio.duration,true):'',
      audioName:audio.file.name,audioSize:audio.file.size,duration:audio.duration,
      client:names,scratch:true,vars:Object.keys(wVars).length?wVars:undefined};
    const w=await createWork({name:name.trim()||baseName(audio.file.name)||'עבודה ללא שם',raw:'',baseline:'',html:'<p data-t="0"><br></p>',speakers,meta});
    if(audio.handle)await saveHandle(w.id,audio.handle);
    saveFolder();
    onCreated(w,audio.file);
  }

  async function go(){
    const scratch=!raw.trim();
    if(scratch&&!audio){setErr('צריך להדביק את הפלט של תוכנת התמלול, או לפתוח הקלטה (בשלב 3) כדי לתמלל מההתחלה.');return;}
    setBusy(true);setErr('');
    try{
      const year=recDate?recDate.slice(0,4):'';
      if(scratch){await goScratch(year);setBusy(false);return;}
      // ישיבה: בתמליל השם המקוצר (עו"ד י. כהן), וברשימת המשתתפים השם המלא
      const fullBy=Object.fromEntries(names.filter(c=>meeting&&(c.full||'').trim()).map(c=>[c.name.trim(),c.full.trim()]));
      const rowsT=rows.map(r=>fullBy[r.name]?{...r,name:shortOf(fullBy[r.name])||r.name}:r);
      const res=processRaw({raw,rows:rowsT,settings,rules,year});
      const fullByShort=Object.fromEntries(Object.values(fullBy).map(f=>[shortOf(f),f]));
      res.speakers=res.speakers.map(sp=>fullByShort[sp.name]?{...sp,full:fullByShort[sp.name]}:sp);
      const meta={recDate,fDate:isoToHeb(recDate),fYear:year,fOrder:fo?'':order.trim(),folder:folder||undefined,
        fName:audio?baseName(audio.file.name):'',
        fLen:audio&&audio.duration?fmtTime(audio.duration,true):'',
        audioName:audio?audio.file.name:'',audioSize:audio?audio.file.size:0,duration:audio?audio.duration:null,
        client:names,mapping:rows.map(({orig,name,gender,count})=>({orig,name,gender,count})),
        report:res.report,foreign:res.foreign,vars:Object.keys(wVars).length?wVars:undefined};
      const w=await createWork({name:name.trim()||'עבודה ללא שם',raw,baseline:res.baseline,html:res.html,speakers:res.speakers,meta});
      if(audio&&audio.handle)await saveHandle(w.id,audio.handle);
      // הדוברים של הלקוח נשמרים בתיקייה לקבצים הבאים
      saveFolder();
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
          <p className="hint">רוצה לתמלל מההתחלה, בלי תמלול AI? משאירים את התיבה ריקה, פותחים הקלטה בשלב 3, ומסך העבודה נפתח ריק עם הדוברים מוכנים.</p>
          <textarea id="rawInput" value={raw} onChange={e=>setRaw(e.target.value)}
            placeholder={'מדביקים כאן את הפלט של Timeless, למשל:\nSpeaker 1: (0:00) : טקסט...\nSpeaker 2: (0:15) : טקסט...'}/>
          <div className="row"><label className="btn btn-ghost">פתיחת קובץ (TXT / Word)<input type="file" accept=".txt,.docx" hidden onChange={onRawFile}/></label></div>
        </div>
        <div className="card">
          <h2><span className="step">2</span> הדוברים, כפי שקיבלת מהלקוח</h2>
          <p className="hint">כשהמערכת יודעת את השמות, היא רק צריכה לשייך: לפי הצגה עצמית, פנייה בשם, תואר ולשון זכר או נקבה. כדאי למלא לפני העיבוד. אפשר גם להשאיר ריק.</p>
          {meeting&&<p className="hint" style={{marginTop:0}}>ישיבה: כותבים שם מלא ותפקיד (מר ירון סלמן, חבר מועצה). בתמליל יופיע "מר י. סלמן", וברשימת הנוכחים השם המלא. נשמר בתיקייה לישיבה הבאה.</p>}
          {client.map((c,i)=>(
            <div key={i} className="row" style={{marginTop:6}}>
              {meeting&&<input type="text" className="search" style={{flex:2,minWidth:200}} placeholder={'שם מלא ותפקיד, למשל עו"ד יוסי כהן, יו"ר'} value={c.full||''}
                onChange={e=>setFullC(i,e.target.value)}/>}
              <input type="text" className="search" style={{flex:1,minWidth:150}} placeholder={'שם, למשל '+(i?'ירון':'אורית')} value={c.name}
                onChange={e=>setC(i,{name:e.target.value,autoName:false})}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setClient(cs=>[...cs,{name:'',gender:''}]);}}}/>
              <select value={c.gender} onChange={e=>setC(i,{gender:e.target.value})} className="search" style={{minWidth:90}}>
                <option value="">מין</option><option value="f">אישה</option><option value="m">גבר</option></select>
              {client.length>1&&<button className="btn btn-ghost btn-sm" onClick={()=>setClient(cs=>cs.filter((x,j)=>j!==i))}>✕</button>}
            </div>))}
          <div className="row"><button className="btn btn-ghost btn-sm" onClick={()=>setClient(cs=>[...cs,{name:'',gender:''}])}>+ דובר נוסף</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPaste(paste==null?'':null)} title="מדביקים רשימת נוכחים מפרוטוקול קודם, שורה לכל אחד">הדבקת רשימה</button></div>
          {paste!=null&&<div style={{marginTop:6}}>
            <textarea rows={6} style={{width:'100%'}} value={paste} onChange={e=>setPaste(e.target.value)} autoFocus
              placeholder={'שורה לכל משתתף, למשל:\nמר אלי דוקורסקי- ראש העיר\nעו"ד מימון פאר- חבר מועצה'}/>
            <div className="row"><button className="btn btn-primary btn-sm" onClick={addPasted}>הוספה לרשימה</button></div></div>}
        </div>
      </div>
      <div className="col">
        <div className="card">
          <h2><span className="step">3</span> ההקלטה ופרטי העבודה</h2>
          <div className="row" style={{marginTop:0,marginBottom:12}}>
            <button className="btn btn-primary" onClick={openAudio}>פתיחת הקלטה</button>
            <input id="audioIn" type="file" accept="audio/*,video/*" hidden onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)onAudio(f,null);}}/>
            {audio&&<span className="hint" style={{margin:0}}><b>{audio.file.name}</b> · {mb(audio.file.size)} · {audio.duration?fmtTime(audio.duration,true):'בודקת אורך...'}</span>}
          </div>
          <p className="hint">ההקלטה נשארת במחשב שלך ומתנגנת בדפדפן. שם הקובץ ואורך ההקלטה נלקחים ממנה, וגם התאריך, אם הוא כתוב בשם הקובץ.</p>
          <div className="fields">
            <div><label>תיקייה</label><select value={folder} onChange={e=>{if(e.target.value==='__new')newFolder();else chooseFolder(e.target.value);}}>
              <option value="">בלי תיקייה</option>{folders.map(f=><option key={f.id} value={f.id}>{f.name}{f.order?' · '+f.order:''}</option>)}
              <option value="__new">+ תיקייה חדשה...</option></select>
              {fo&&<small className="hint" style={{display:'block',margin:'4px 0 0'}}>{folderSummary(fo,nwTpls,settings)}</small>}</div>
            <div><label>שם העבודה</label><input type="text" value={name} onChange={e=>setName(e.target.value)}/></div>
            {fo?<div><label>מספר הזמנה (מהתיקייה)</label><input type="text" value={fo.order||''} disabled/></div>
              :<div><label>מספר הזמנה</label><input type="text" value={order} onChange={e=>setOrder(e.target.value)}/></div>}
            <div><label>תאריך ההקלטה (גם שנה לתאריכים שנאמרו בלי שנה)</label><input type="date" value={recDate} onChange={e=>setRecDate(e.target.value)}/></div>
          </div>
          {nwFields.length>0&&<div style={{marginTop:10}}>
            <p className="hint" style={{margin:'0 0 4px'}}>פרטים לדף הייצוא של העבודה הזו{fo?' (ריק = מה שמוגדר בתיקייה)':''}. אפשר לשנות גם אחר כך במסך העבודה. הנוכחים נלקחים מרשימת הדוברים.</p>
            <FieldsForm fields={nwFields} own={wVars} inherited={(fo&&fo.vars)||{}} from={fo?'התיקייה':''} onCommit={setWVars}/></div>}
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
            <button className="btn btn-run" onClick={go} disabled={busy}>{busy?'מעבדת...':!raw.trim()&&audio?'פתיחת מסך העבודה לתמלול מההתחלה':'עיבוד ופתיחת מסך העבודה'}</button>
          </div>
          {onCancel&&<div className="row"><button className="btn btn-ghost btn-sm" onClick={onCancel}>חזרה לרשימת העבודות</button></div>}
          {err&&<p className="err">{err}</p>}
        </div>
      </div>
    </div>
  );
}

/* מה התיקייה קובעת: דף ייצוא, סוג תמלול, שדות */
function folderSummary(f,tpls,settings){
  if(!f)return '';
  const t=f.template?(f.template==='plain'?'דף פשוט':((tpls.find(x=>x.id===f.template)||{}).name||'דף שנבחר')):'ברירת המחדל';
  const n=Object.values(f.vars||{}).filter(v=>v&&String(v).trim()).length;
  return 'דף ייצוא: '+t+' · '+(f.kind==='meeting'?'ישיבות':'שיחה רגילה')+(n?' · '+n+' שדות מולאו':'');
}

/* ---------- רשימת העבודות, לפי תיקיות ---------- */
function FolderForm({init,onSave,onCancel,settings}){
  const [name,setName]=useState(init?init.name:'');
  const [order,setOrder]=useState(init?init.order||'':'');
  const [tpl,setTpl]=useState(init?init.template||'':'');
  const [tpls,setTpls]=useState([]);
  useEffect(()=>{listTemplates().then(setTpls).catch(()=>{});},[]);
  const [vars,setVars]=useState(init&&init.vars||{});
  const fields=useTemplateFields(settings,tpl||settings.defaultTemplate||null);
  const [kind,setKind]=useState(init&&init.kind||'');
  const save=()=>onSave({name:name.trim(),order:order.trim(),template:tpl||undefined,vars,kind:kind||undefined});
  return (
    <div className="row folder-form">
      <input className="search" style={{flex:2,minWidth:160}} placeholder="שם התיקייה, למשל שם הלקוח" value={name} autoFocus onChange={e=>setName(e.target.value)}/>
      <input className="search" style={{flex:1,minWidth:110}} placeholder="מספר הזמנה" value={order} onChange={e=>setOrder(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&name.trim())save();}}/>
      {tpls.length>0&&<select className="search" style={{minWidth:130}} value={tpl} onChange={e=>setTpl(e.target.value)} title="דף הייצוא לתיקייה">
        <option value="">דף ייצוא: ברירת המחדל</option>{tpls.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}
      <select className="search" style={{minWidth:120}} value={kind} onChange={e=>setKind(e.target.value)} title="סוג התמלול לעבודות בתיקייה">
        <option value="">שיחה רגילה</option><option value="meeting">ישיבות</option></select>
      <button className="btn btn-primary btn-sm" disabled={!name.trim()} onClick={save}>שמירה</button>
      <button className="btn btn-ghost btn-sm" onClick={onCancel}>ביטול</button>
      {fields.length>0&&<div style={{flexBasis:'100%'}}>
        <p className="hint" style={{margin:'6px 0 0'}}>שדות של דף הייצוא, לכל העבודות בתיקייה (בעבודה עצמה אפשר לשנות):</p>
        <FieldsForm fields={fields} own={vars} onCommit={setVars}/></div>}
    </div>
  );
}

export default function WorksTab({rules,settings,setSettings,currentId,onOpen,onCreated,onMoved,onRenamed}){
  const [works,setWorks]=useState(null);
  const [err,setErr]=useState('');
  const [adding,setAdding]=useState(null);   // null, או {folder}
  const [editF,setEditF]=useState(null);     // 'new' או id של תיקייה
  const [closed,setClosed]=useState({});
  const [tplList,setTplList]=useState([]);
  useEffect(()=>{listTemplates().then(setTplList).catch(()=>{});},[editF]);
  const folders=foldersOf(settings);
  const load=()=>listWorks().then(setWorks).catch(e=>{setWorks([]);setErr(e.message);});
  useEffect(()=>{load();},[]);

  if(adding||(works&&!works.length&&!err&&!folders.length))return <NewWork rules={rules} settings={settings} setSettings={setSettings}
    folderId={adding&&adding.folder}
    onCancel={works&&(works.length||folders.length)?()=>setAdding(null):null}
    onCreated={(w,file)=>{setAdding(null);onCreated(w,file);}}/>;

  async function del(w){
    if(!confirm(`למחוק את "${w.name}"? הזיכרון של המערכת לא נפגע.`))return;
    try{await deleteWork(w.id);load();}catch(e){setErr(e.message);}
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
  }
  async function rename(w){
    const n=prompt('שם חדש לעבודה:',w.name);if(!n||!n.trim()||n.trim()===w.name)return;
    setWorks(ws=>ws.map(x=>x.id===w.id?{...x,name:n.trim()}:x));
    try{await updateWork(w.id,{name:n.trim()});if(onRenamed)onRenamed(w.id,n.trim());}catch(e){setErr(e.message);}
  }
  async function move(w,fid){
    const meta={...(w.meta||{})};if(fid)meta.folder=fid;else delete meta.folder;
    setWorks(ws=>ws.map(x=>x.id===w.id?{...x,meta}:x));
    try{await updateWork(w.id,{meta});if(onMoved)onMoved(w.id,meta);}catch(e){setErr(e.message);}
  }

  const groups=[...folders.map(f=>({f,list:(works||[]).filter(w=>w.meta&&w.meta.folder===f.id)})),
    {f:null,list:(works||[]).filter(w=>!(w.meta&&w.meta.folder&&folders.some(f=>f.id===w.meta.folder)))}];
  const row=w=>(
    <tr key={w.id} style={w.id===currentId?{background:'#f5f8fb'}:null}>
      <td><b style={{fontWeight:500}}>{w.name}</b>{w.meta&&w.meta.audioName&&<small className="cnt" style={{display:'block'}}>{w.meta.audioName}</small>}</td>
      <td className="cnt">{(w.meta&&w.meta.fDate)||''}</td>
      <td className="cnt">{(w.meta&&w.meta.fLen)||''}</td>
      <td className="cnt">{new Date(w.updated_at).toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'})}</td>
      <td>{w.status==='done'?<span className="badge b-auto">הסתיים</span>:<span className="badge b-flag">בעבודה</span>}</td>
      <td style={{whiteSpace:'nowrap'}}>
        <button className="btn btn-primary btn-sm" onClick={()=>onOpen(w.id,'work')}>מסך עבודה</button>{' '}
        <button className="btn btn-ghost btn-sm" onClick={()=>onOpen(w.id,'fix')}>סקירה וייצוא</button>{' '}
        {folders.length>0&&<select className="mv" value={(w.meta&&w.meta.folder)||''} onChange={e=>move(w,e.target.value)} title="העברה לתיקייה">
          <option value="">בלי תיקייה</option>{folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}{' '}
        <button className="btn btn-ghost btn-sm" onClick={()=>rename(w)}>שינוי שם</button>{' '}
        <button className="btn btn-danger btn-sm" onClick={()=>del(w)}>מחיקה</button>
      </td>
    </tr>);
  return (
    <div className="wrap one">
      <div className="card">
        <h2>העבודות שלך</h2>
        <div className="row" style={{marginTop:0,marginBottom:12}}>
          <button className="btn btn-primary" onClick={()=>setAdding({folder:''})}>+ עבודה חדשה</button>
          <button className="btn btn-ghost" onClick={()=>setEditF('new')}>+ תיקייה חדשה</button>
        </div>
        {editF==='new'&&<FolderForm settings={settings} onSave={v=>saveFolder('new',v)} onCancel={()=>setEditF(null)}/>}
        <p className="hint">תיקייה מאגדת כמה קבצים של אותה עבודה. מספר ההזמנה והדוברים של הלקוח מוגדרים בה פעם אחת וחלים על כל הקבצים, גם בייצוא.</p>
        {err&&<p className="err">{/works/.test(err)?'טבלת העבודות עוד לא קיימת במסד. צריך להריץ את פקודת ה-SQL החדשה ב-Supabase.':err}</p>}
        {works===null?<p className="empty">טוענת...</p>:
        <table><thead><tr><th>שם</th><th>תאריך ההקלטה</th><th>אורך</th><th>עודכן</th><th>מצב</th><th></th></tr></thead>
          {groups.map(({f,list})=>{
            if(!f&&!list.length)return null;
            const key=f?f.id:'none';const isClosed=closed[key];
            return <tbody key={key}>
              {(f||folders.length>0)&&<tr className="folder-row"><td colSpan={6}>
                {f&&editF===f.id?<FolderForm settings={settings} init={f} onSave={v=>saveFolder(f.id,v)} onCancel={()=>setEditF(null)}/>:
                <div className="folder-head">
                  <button className="lnk" onClick={()=>setClosed(c=>({...c,[key]:!c[key]}))}>{isClosed?'◂':'▾'} 📁 <b>{f?f.name:'בלי תיקייה'}</b></button>
                  {f&&f.order&&<span className="cnt">הזמנה {f.order}</span>}
                  {f&&<span className="cnt">{folderSummary(f,tplList,settings)}</span>}
                  <span className="cnt">{list.length} קבצים{(t=>t?' · סה"כ '+fmtTime(t,true):'')(list.reduce((a,w)=>a+((w.meta&&w.meta.duration)||0),0))}</span>
                  {f&&<span className="fh-btns">
                    <button className="btn btn-primary btn-sm" onClick={()=>setAdding({folder:f.id})}>+ קובץ לתיקייה</button>
                    <button className="btn btn-ghost btn-sm" onClick={()=>setEditF(f.id)}>עריכה</button>
                    <button className="btn btn-danger btn-sm" onClick={()=>delFolder(f)}>מחיקה</button></span>}
                </div>}
              </td></tr>}
              {!isClosed&&list.map(row)}
              {!isClosed&&f&&!list.length&&<tr><td colSpan={6} className="empty">אין עדיין קבצים בתיקייה.</td></tr>}
            </tbody>;})}
        </table>}
      </div>
    </div>
  );
}
