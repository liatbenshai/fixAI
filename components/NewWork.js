'use client';
import {useEffect,useMemo,useState} from 'react';
import {createWork,updateWork,deleteWork} from '../lib/db.js';
import {addPages} from '../lib/recPages.js';
import {readTextFile} from '../lib/files.js';
import {readPeopleFile} from '../lib/peopleFile.js';
import {parseLines} from '../lib/engine.js';
import {assignKnown} from '../lib/speakers.js';
import {fmtTime,dateFromName,timeFromName} from '../lib/doc.js';
import {isListField} from '../lib/people.js';
import {inheritedVars} from '../lib/fields.js';
import {foldersOf,newFolderId,rememberLists,missingClientJob} from '../lib/folders.js';
import {listTemplates} from '../lib/templates.js';
import FieldsForm,{useTemplateFields} from './FieldsForm.js';
import {useRowListen,RowListenBtn} from './RowListen.js';
import {sampleWindows} from '../lib/recSummary.js';
import {canPick,pickAudio,pickAudioMany,audioDuration,saveHandle,mb} from '../lib/audio.js';
import {personOf,clientOf,parseRoster} from '../lib/roster.js';
import {typesOf,parseTypes,typeFieldOf,varsWithType} from '../lib/meetingTypes.js';
import RosterEditor from './RosterEditor.js';
import {ROLE_SUGGEST,genderOfRole,ordWord} from '../lib/speakerHints.js';
import {genderOfDesc} from '../lib/convTemplates.js';
import RangeInputs from './work/RangeInputs.js';
import {rangeOf} from '../lib/range.js';
import {ConvContext,RecorderSheetInput,SmartPanel} from './SpeakerExtras.js';
import {roleOfC} from './work/SmartRedo.js';
import RecSummary from './RecSummary.js';
import {scratchWork,processedWork} from '../lib/newWorkBuild.js';

/* ---------- עבודה חדשה: קליטה ועיבוד ראשוני ---------- */
export function NewWork({rules,settings,setSettings,folderId,pending,jobNos,onCreated,onCancel}){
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
  // pending: עבודה ממתינה שמעלים לה עכשיו את התמלול. היא נמחקת ובמקומה נוצרת העבודה המלאה, עם אותו מספר עבודה ויעד
  const pm=(pending&&pending.meta)||{};
  const [name,setName]=useState(pending&&pending.name!=='עבודה '+(pm.jobNo||'')?pending.name:'');
  const [jobNo,setJobNo]=useState(pm.jobNo||'');
  const [recDate,setRecDate]=useState('');
  const [recTime,setRecTime]=useState('');
  const [order,setOrder]=useState('');
  const [audio,setAudio]=useState(null);   // {file, handle, duration}
  const [client,setClient]=useState(()=>{const f=folders.find(x=>x.id===folderId);return [{name:'',gender:''},{name:'',gender:''}];});   // דוברי הדיון הקודם לא נכנסים לבד: מוצעים מתחת לטבלה
  // סוג השיחה ורמזים, דף מקליט, וסיכום הזיהוי החכם
  const [ctx,setCtx]=useState(()=>{const f=folders.find(x=>x.id===folderId);return {type:(f&&f.ctxType)||'',notes:''};});
  const [sheet,setSheet]=useState(null);
  const [rng,setRng]=useState([]);   // תמלול חלקי: שורות [התחלה,סיום] כפי שהוקלדו
  const [smartSum,setSmartSum]=useState(null);
  function newFolder(){
    const n=prompt('שם התיקייה (למשל שם הלקוח):');if(!n||!n.trim())return;
    const o=prompt('מספר הזמנה לכל הקבצים בתיקייה (אפשר להשאיר ריק):')||'';
    const f={id:newFolderId(),name:n.trim(),order:o.trim()};
    setSettings({folders:[...folders,f]});setFolder(f.id);
  }
  // בחירת תיקייה ממלאת את הדוברים של הלקוח ששמורים בה
  function chooseFolder(id){
    setFolder(id);setMType('');const f=folders.find(x=>x.id===id);
    if(f&&f.ctxType&&!ctx.type)setCtx(x=>({...x,type:f.ctxType}));
  }
  const [manual,setManual]=useState({});   // שינויים ידניים בשיוך: orig -> {name, gender}
  const [busy,setBusy]=useState(false);
  const [showSum,setShowSum]=useState(false);
  const [absent,setAbsent]=useState([]);   // שמות מהרשימה שסומנו בסיכום כנעדרים
  const [err,setErr]=useState('');
  const [queue,setQueue]=useState([]);   // הקלטות נוספות שבחרת יחד עם הראשונה: [{file,handle}]
  const [done,setDone]=useState(0);      // כמה עבודות כבר נוצרו בתור הזה

  function gotName(fname){
    const base=fname.replace(/\.[^.]+$/,'');
    if(!name)setName(base);
    if(!recDate){const d=dateFromName(fname);if(d)setRecDate(d);}
    if(!recTime){const t=timeFromName(fname);if(t)setRecTime(t);}
  }
  async function onAudio(file,handle){
    setAudio({file,handle,duration:null});gotName(file.name);
    const d=await audioDuration(file);
    setAudio(current=>current?.file===file?{...current,duration:d}:current);
  }
  // טעינת הקלטה רק להאזנה, מתוך חלון הסיכום או שלב 4 (בלי לגעת בשם, בתאריך ובשאר השדות)
  async function attachAudio(file){
    setAudio({file,handle:null,duration:null});
    const d=await audioDuration(file);
    setAudio(current=>current?.file===file?{...current,duration:d}:current);
  }
  async function openAudio(){
    try{
      if(canPick()){
        const items=await pickAudioMany();
        if(!items.length)return;
        onAudio(items[0].file,items[0].handle);setQueue(items.slice(1));setDone(0);
      }else document.getElementById('audioIn').click();
    }catch(e){if(e.name!=='AbortError')setErr(e.message);}
  }
  // כמה הקלטות נבחרו: הראשונה נטענת, והשאר מחכות בתור. אחרי כל עבודה שנשמרת נטענת הבאה עם אותם דוברים ותיקייה
  function onAudioMany(fs){
    if(!fs.length)return;
    onAudio(fs[0],null);setQueue(fs.slice(1).map(file=>({file,handle:null})));setDone(0);
  }
  function finish(w,file){
    if(!queue.length){onCreated(w,file);return;}
    const [nx,...rest]=queue;
    setQueue(rest);setDone(d=>d+1);
    setRaw('');setName('');setRecDate('');setRecTime('');setManual({});setAbsent([]);setSmartSum(null);setRng([]);setSheet(null);setWVars({});setErr('');
    setAudio(null);onAudio(nx.file,nx.handle);
    window.scrollTo({top:0});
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
  const listenL=useRowListen(audio?audio.file:null);
  const wins=useMemo(()=>{try{return sampleWindows(raw,rows,audio?audio.duration:null);}catch(e){return {};}},[raw,auto,audio]);
  const names=client.filter(c=>c.name.trim());

  const setC=(i,patch)=>setClient(cs=>cs.map((c,j)=>j===i?{...c,...patch}:c));
  // ישיבה: שם מלא ותפקיד לכל משתתף. השם לזיהוי נגזר ממנו, והמין מהתואר (מר, גב')
  const meeting=!!(fo&&fo.kind==='meeting');
  const useRole=!!(fo&&fo.roleLabels);
  const setFullC=(i,v)=>setClient(cs=>cs.map((c,j)=>{
    if(j!==i)return c;const p=personOf(v);
    const auto=!c.name.trim()||c.autoName;
    return {...c,full:v,...(p&&auto?{name:p.name,autoName:true}:{}),...(p&&p.gender&&!c.gender?{gender:p.gender}:{})};
  }));
  // דוברי הדיון הקודם בתיקייה: הצעה בלבד, מי שלא נבחר לא נכנס לעבודה
  const prevPeople=((fo&&fo.client)||[]).filter(c=>(c.name||'').trim()&&!client.some(x=>x.name.trim()===c.name.trim()));
  const prevLists=Object.entries((fo&&fo.vars)||{}).filter(([k,v])=>v&&String(v).trim()&&nwFields.some(f=>f.name===k&&isListField(f.name,f.def))&&!(wVars[k]||'').trim());
  const roster=(fo&&fo.roster)||[];
  const [editRoster,setEditRoster]=useState(false);
  const inWork=e=>client.some(c=>c.name.trim()===e.name);
  function toggleRoster(e){
    if(inWork(e))setClient(cs=>{const n=cs.filter(c=>c.name.trim()!==e.name);return n.length?n:[{name:'',gender:''}];});
    else setClient(cs=>[...cs.filter(c=>c.name.trim()||(c.full||'').trim()),clientOf(e,meeting)]);
  }
  const pickAll=()=>setClient(cs=>{const keep=cs.filter(c=>(c.name.trim()||(c.full||'').trim())&&!roster.some(e=>e.name===c.name.trim()));
    return [...roster.map(e=>clientOf(e,meeting)),...keep];});
  // סוג הישיבה: לכל לקוח רשימה משלו, והבחירה נכנסת גם לשדה בדף הייצוא אם יש כזה
  const mTypes=typesOf(fo);
  const [mType,setMType]=useState('');
  const pickType=t=>{setMType(t);setCtx(x=>({...x,type:t||x.type}));setWVars(v=>varsWithType(v,nwFields,t));};
  const addType=()=>{const t=prompt('סוג ישיבה חדש (למשל ישיבת דירקטוריון):');if(!t||!t.trim())return;
    const n=parseTypes([...mTypes,t].join('\n'));
    if(fo)setSettings({folders:folders.map(f=>f.id===fo.id?{...f,meetingTypes:n}:f)});pickType(t.trim());};
  const saveRoster=list=>fo&&setSettings({folders:folders.map(f=>f.id===fo.id?{...f,roster:list}:f)});
  const [paste,setPaste]=useState(null);
  const [moreSp,setMoreSp]=useState(false);
  const spExtra=moreSp||client.some(c=>(c.desc||'').trim()||(c.order||'')||(c.label||'').trim());
  function addPasted(){
    const list=String(paste||'').split(/\n/).map(personOf).filter(Boolean);
    if(list.length)setClient(cs=>[...cs.filter(c=>c.name.trim()||(c.full||'').trim()),...list.filter(p=>!cs.some(c=>c.name.trim()===p.name)).map(p=>meeting?{...p,autoName:true}:{name:p.name,gender:p.gender})]);
    setPaste(null);
  }
  // קובץ וורד עם שמות הדוברים: הטקסט נכנס לתיבת ההדבקה לבדיקה, ואז "הוספה לרשימה"
  async function onPeopleFile(e){
    const f=e.target.files[0];e.target.value='';if(!f)return;
    try{const t=await readPeopleFile(f);if(!t.trim()){setErr('לא נמצאו שמות בקובץ.');return;}setErr('');setPaste(t);}
    catch(x){setErr('לא הצלחתי לקרוא את הקובץ: '+x.message);}
  }
  const pickName=(orig,val)=>{
    const c=names.find(x=>x.name.trim()===val);
    setManual(m=>({...m,[orig]:{name:val,gender:c?c.gender:(rows.find(r=>r.orig===orig)||{}).gender||''}}));
  };

  // פעולות מהירות מסיכום ההקלטה
  function addNameFor(orig,nm,gender){
    setClient(cs=>[...cs.filter(c=>c.name.trim()||(c.full||'').trim()),{name:nm,gender:gender||''}]);
    setManual(m=>({...m,[orig]:{name:nm,gender:gender||''}}));
  }
  function markAbsent(nm){
    setAbsent(a=>a.includes(nm)?a:[...a,nm]);
    const f=nwFields.find(x=>/חסרים|נעדרים/.test(x.name));
    if(f){const c=names.find(x=>x.name.trim()===nm);const line=(c&&c.full)||nm;
      setWVars(v=>({...v,[f.name]:[(v[f.name]||'').trim(),line].filter(Boolean).join('\n')}));}
  }
  function moveToFolder(id){
    chooseFolder(id);const f=folders.find(x=>x.id===id);
    if(f&&(f.client||[]).length)setClient(f.client.map(c=>({...c})));
    setManual({});setAbsent([]);
  }

  // הדוברים של הלקוח ורשימות האנשים (נוכחים, משתתפים...) נשמרים בתיקייה לעבודה הבאה
  function saveFolder(){
    if(!fo)return;
    const lists=rememberLists(settings,fo.id,wVars,nwFields);
    const base=lists?lists.folders:folders;
    if(!names.length&&!lists&&!ctx.type.trim())return;
    setSettings({folders:base.map(f=>f.id===fo.id?{...f,...(names.length?{client:names}:{}),...(ctx.type.trim()?{ctxType:ctx.type.trim()}:{})}:f)});
  }
  const ctxMeta=()=>ctx.type.trim()||ctx.notes.trim()?{type:ctx.type.trim(),notes:ctx.notes.trim(),...(ctx.template?{template:ctx.template}:{})}:undefined;
  // תמלול מההתחלה: בלי פלט של תוכנה, רק הקלטה. נפתח מסך עבודה עם פסקה ריקה, והדוברים מהשלב השני מוכנים עם קודים
  // דפי המקליט המקוריים נשמרים במחשב לעבודה, ומספרי הדוברים מהדף נשמרים עם העבודה
  async function keepSheet(w){
    if(!sheet)return;
    try{
      const seats=((sheet.seats&&sheet.seats.length?sheet.seats.filter(x=>!x.absent):sheet.people)||[]).filter(x=>x.name&&String(x.num??'').trim()!=='').map(x=>({num:String(x.num).trim(),name:x.name}));
      if(seats.length){w.meta={...(w.meta||{}),recSeats:seats};await updateWork(w.id,{meta:w.meta});}
      if(sheet.rows&&sheet.rows.length){w.meta={...(w.meta||{}),recSheet:{rows:sheet.rows.map(r=>({time:r.time||'',num:r.num||'',name:r.name||'',words:r.words||'',sure:r.sure})),start:sheet.start||'',timeKind:sheet.timeKind||'',seats:sheet.seats||[]}};await updateWork(w.id,{meta:w.meta});}
      if(sheet.agenda&&sheet.agenda.length){w.meta={...(w.meta||{}),recAgenda:sheet.agenda};await updateWork(w.id,{meta:w.meta});}
      if(sheet.files&&sheet.files.length)await addPages(w.id,sheet.files);
    }catch(e){}
  }
  const buildArgs=()=>({names,rows,raw,settings,rules,useRole,meeting,recDate,recTime,fo,order,folder,audio,wVars,rng,ctxMeta:ctxMeta(),smartSum,name,meetingType:mType,jobNo:jobNo.trim(),due:pm.due});
  async function goScratch(year){
    const w=await createWork(scratchWork(buildArgs(),year));
    await keepSheet(w);
    if(audio.handle)await saveHandle(w.id,audio.handle);
    if(pending)await deleteWork(pending.id);
    saveFolder();
    finish(w,audio.file);
  }

  async function go(){
    const miss=missingClientJob(folder,jobNo);if(miss){setErr(miss);return;}
    const scratch=!raw.trim();
    if(scratch&&!audio){setErr('צריך להדביק את הפלט של תוכנת התמלול, או לפתוח הקלטה (בשלב 2) כדי לתמלל מההתחלה.');return;}
    setBusy(true);setErr('');
    try{
      const year=recDate?recDate.slice(0,4):'';
      if(scratch){await goScratch(year);setBusy(false);return;}
      const w=await createWork(await processedWork(buildArgs(),year));
      await keepSheet(w);
      if(audio&&audio.handle)await saveHandle(w.id,audio.handle);
      if(pending)await deleteWork(pending.id);
      // הדוברים של הלקוח נשמרים בתיקייה לקבצים הבאים
      saveFolder();
      finish(w,audio?audio.file:null);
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
          <p className="hint">רוצה לתמלל מההתחלה, בלי תמלול AI? משאירים את התיבה ריקה, פותחים הקלטה בשלב 2, ומסך העבודה נפתח ריק עם הדוברים מוכנים.</p>
          <textarea id="rawInput" value={raw} onChange={e=>setRaw(e.target.value)}
            placeholder={'מדביקים כאן את הפלט של Timeless, למשל:\nSpeaker 1: (0:00) : טקסט...\nSpeaker 2: (0:15) : טקסט...'}/>
          <div className="row"><label className="btn btn-ghost">פתיחת קובץ (TXT / Word)<input type="file" accept=".txt,.docx" hidden onChange={onRawFile}/></label></div>
        </div>
        <div className="card">
          <h2><span className="step">2</span> ההקלטה ופרטי העבודה</h2>
          <div className="row" style={{marginTop:0,marginBottom:12}}>
            <button className="btn btn-primary" onClick={openAudio} disabled={busy}>{audio?'החלפת הקלטה':'פתיחת הקלטה'}</button>
            {audio&&<button type="button" className="btn" disabled={busy} onClick={()=>{if(queue.length&&!window.confirm('לנתק גם את ההקלטות הממתינות בתור?'))return;setAudio(null);setQueue([]);setDone(0);}}>ניתוק הקלטה</button>}
            <input id="audioIn" type="file" multiple accept="audio/*,video/*" hidden onChange={e=>{const fs=[...e.target.files];e.target.value='';onAudioMany(fs);}}/>
            {audio&&<span className="hint" style={{margin:0}}><b>{audio.file.name}</b> · {mb(audio.file.size)} · {audio.duration?fmtTime(audio.duration,true):'בודקת אורך...'}</span>}
          </div>
          {(queue.length>0||done>0)&&<p className="hint" style={{background:'#eef6ff',padding:'6px 10px',borderRadius:8}}><b>הקלטה {done+1} מתוך {done+1+queue.length}.</b> {queue.length?`אחרי "עיבוד ופתיחת מסך העבודה" נשמרת העבודה בתיקייה ונטענת ההקלטה הבאה (${queue[0].file.name}), עם אותם דוברים. התמליל והתאריך מתחילים מחדש.`:'זו ההקלטה האחרונה. אחרי העיבוד היא נפתחת במסך העבודה, והקודמות מחכות בתיקייה.'}</p>}
          <p className="hint">אפשר לבחור כמה הקלטות בבת אחת בלחיצה על "פתיחת הקלטה". ההקלטה נשארת במחשב שלך ומתנגנת בדפדפן. שם הקובץ ואורך ההקלטה נלקחים ממנה, וגם התאריך, אם הוא כתוב בשם הקובץ.</p>
          <div className="fields">
            <div><label>לקוח (תיקייה) *</label><select value={folder} onChange={e=>{if(e.target.value==='__new')newFolder();else chooseFolder(e.target.value);}}>
              <option value="" disabled>בחרי לקוח...</option>{folders.map(f=><option key={f.id} value={f.id}>{f.name}{f.order?' · '+f.order:''}</option>)}
              <option value="__new">+ תיקייה חדשה...</option></select>
              {fo&&<small className="hint" style={{display:'block',margin:'4px 0 0'}}>{folderSummary(fo,nwTpls,settings)}</small>}</div>
            <div><label>מספר עבודה *</label><input type="text" list="jobNosList" value={jobNo} onChange={e=>setJobNo(e.target.value)} placeholder="למשל 4512"/>
              <datalist id="jobNosList">{(jobNos||[]).map(j=><option key={j} value={j}/>)}</datalist></div>
            <div><label>שם העבודה</label><input type="text" value={name} onChange={e=>setName(e.target.value)}/></div>
            {fo?<div><label>מספר הזמנה (מהתיקייה)</label><input type="text" value={fo.order||''} disabled/></div>
              :<div><label>מספר הזמנה</label><input type="text" value={order} onChange={e=>setOrder(e.target.value)}/></div>}
            <div><label>תאריך ההקלטה (גם שנה לתאריכים שנאמרו בלי שנה)</label><input type="date" value={recDate} onChange={e=>setRecDate(e.target.value)}/></div>
            <div><label>שעת ההקלטה</label><input type="time" value={recTime} onChange={e=>setRecTime(e.target.value)}/></div>
          </div>
        </div>
      </div>
      <div className="col">
        {(nwFields.length>0||meeting||mTypes.length>0)&&<div className="card" id="meetingDetails" style={{borderInlineStart:'4px solid var(--primary,#2b6cb0)'}}>
          <h2>פרטי {meeting||mTypes.length?'הישיבה':'העבודה'} לדף הייצוא</h2>
          <p className="hint" style={{marginTop:0}}>כאן ממלאים את מה שמופיע בראש הדף של הלקוח: {nwFields.length?nwFields.filter(f=>!f.main).slice(0,6).map(f=>f.name).join(', ')+(nwFields.length>6?'...':''):'מספר ישיבה, נוכחים, חסרים, מקום'}.{fo?' ריק = מה שמוגדר ללקוח.':''} אפשר לשנות גם אחר כך במסך העבודה, בכפתור "פרטי הדיון".</p>
          {fo&&(meeting||mTypes.length>0)&&<div className="fields" style={{marginBottom:8}}><div><label>סוג הישיבה</label>
            <div className="row" style={{margin:0}}>
              <select value={mType} onChange={e=>{if(e.target.value==='__new')addType();else pickType(e.target.value);}}>
                <option value="">לא נבחר</option>{mTypes.map(t=><option key={t} value={t}>{t}</option>)}<option value="__new">+ סוג חדש...</option></select>
              {mType&&!typeFieldOf(nwFields)&&<small className="hint">בדף הייצוא של הלקוח אין שדה "סוג ישיבה", הסוג נשמר בעבודה.</small>}</div></div></div>}
          {nwFields.length>0&&<div>
            <FieldsForm fields={nwFields} own={wVars} inherited={inheritedVars(fo,nwFields)} from={fo?'התיקייה':''} onCommit={setWVars}/>
            {prevLists.length>0&&<p className="hint" style={{margin:'4px 0'}}>מהדיון הקודם בתיקייה: {prevLists.map(([k])=><button key={k} className="lnk" style={{marginInlineEnd:8}} onClick={()=>setWVars(v=>({...v,[k]:fo.vars[k]}))}>למלא "{k}" משם</button>)}</p>}</div>}
        </div>}
        <div className="card">
          <h2><span className="step">3</span> הדוברים, כפי שקיבלת מהלקוח</h2>
          <p className="hint">כשהמערכת יודעת את השמות, היא רק צריכה לשייך: לפי הצגה עצמית, פנייה בשם, תואר ולשון זכר או נקבה. גם התפקיד או הקשר (היו"ר, השופט, אבא, הבת) וסדר הדיבור (מי מדבר ראשון) עוזרים. כדאי למלא לפני העיבוד. אפשר גם להשאיר ריק.</p>
          {useRole&&<p className="hint" style={{marginTop:0}}>בתיקייה הזו מופיע בתמליל התפקיד ולא השם (התובע, ב"כ התובע, השופט א'). אם לא כותבים אחרת, נלקח התפקיד.</p>}
          {meeting&&<p className="hint" style={{marginTop:0}}>ישיבה: כותבים שם מלא ותפקיד (מר ירון סלמן, חבר מועצה). בתמליל יופיע "מר י. סלמן", וברשימת הנוכחים השם המלא. נשמר בתיקייה לישיבה הבאה.</p>}
          {fo&&<div className="roster-pick" style={{background:'#f4f8ff',borderRadius:8,padding:'8px 10px',margin:'6px 0'}}>
            <b>רשימת המשתתפים של {fo.name}</b> <small className="hint">(הכול מוצג, שום דבר לא מסומן לבד: מסמנים מי נוכח בישיבה הזו)</small>
            {roster.length>0?<>
              <div style={{display:'flex',flexWrap:'wrap',gap:'4px 14px',margin:'6px 0'}}>
                {roster.map(e=><label key={e.name} style={{display:'inline-flex',gap:4,alignItems:'center'}} title={e.full||e.name}>
                  <input type="checkbox" checked={inWork(e)} onChange={()=>toggleRoster(e)}/>{e.full||e.name}{e.perm?'':' · מזדמן'}</label>)}
              </div>
              <div className="row" style={{margin:0}}>
                <button className="btn btn-ghost btn-sm" onClick={pickAll}>סימון כולם</button>
                <button className="btn btn-ghost btn-sm" onClick={()=>setClient([{name:'',gender:''},{name:'',gender:''}])}>ניקוי</button>
                <button className="btn btn-ghost btn-sm" onClick={()=>setEditRoster(!editRoster)}>{editRoster?'סגירת הניהול':'ניהול הרשימה'}</button>
              </div></>
              :<p className="hint" style={{margin:'4px 0'}}>עוד אין רשימה ללקוח הזה. <button className="lnk" onClick={()=>setEditRoster(true)}>להוספת משתתפים קבועים ומזדמנים</button>. </p>}
            {editRoster&&<RosterEditor roster={roster} onChange={saveRoster}/>}
          </div>}
          {client.map((c,i)=>(
            <div key={i} className="row" style={{marginTop:6}}>
              {meeting&&<input type="text" className="search" style={{flex:2,minWidth:200}} placeholder={'שם מלא ותפקיד, למשל עו"ד יוסי כהן, יו"ר'} value={c.full||''}
                onChange={e=>setFullC(i,e.target.value)}/>}
              <input type="text" className="search" style={{flex:1,minWidth:150}} placeholder={'שם, למשל '+(i?'ירון':'אורית')} value={c.name}
                onChange={e=>setC(i,{name:e.target.value,autoName:false})}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setClient(cs=>[...cs,{name:'',gender:''}]);}}}/>
              {!meeting&&<input type="text" className="search" list="roleSuggest" style={{flex:1,minWidth:120}} placeholder="תפקיד או קשר, למשל אבא" value={c.role||''}
                onChange={e=>{const v=e.target.value;const g=genderOfRole(v);setC(i,{role:v,...(g&&!c.gender?{gender:g}:{})});}}/>}
              {!meeting&&spExtra&&<input type="text" className="search" style={{flex:2,minWidth:180}} placeholder="תיאור חופשי, למשל מתגרש משלומית" title="עוזר לזהות מי מדבר: תפקיד, קשר, מה שידוע עליו. לא קובע שם בלי ראיה בטקסט" value={c.desc||''}
                onChange={e=>{const v=e.target.value;const g=genderOfDesc(v);setC(i,{desc:v,...(g&&!c.gender?{gender:g}:{})});}}/>}
              {useRole&&spExtra&&<input type="text" className="search" style={{flex:1,minWidth:110}} placeholder={'בתמליל: '+(roleOfC(c)||'למשל השופט א\'')} value={c.label||''}
                title="איך הדובר יופיע לאורך התמליל" onChange={e=>setC(i,{label:e.target.value})}/>}
              {spExtra&&<select value={c.order||''} onChange={e=>setC(i,{order:e.target.value})} className="search" style={{minWidth:92}} title="מי מדבר ראשון בהקלטה, מי שני...">
                <option value="">סדר</option>{client.map((x,k)=><option key={k} value={k+1}>{ordWord(k+1,c.gender)}</option>)}</select>}
              <select value={c.gender} onChange={e=>setC(i,{gender:e.target.value})} className="search" style={{minWidth:90}}>
                <option value="">מין</option><option value="f">אישה</option><option value="m">גבר</option></select>
              {client.length>1&&<button className="btn btn-ghost btn-sm" onClick={()=>setClient(cs=>cs.filter((x,j)=>j!==i))}>✕</button>}
            </div>))}
          {prevPeople.length>0&&<p className="hint" style={{margin:'4px 0'}}>מהדיון הקודם בתיקייה (לא נבחרו, מוסיפים רק מי שנמצא גם בדיון הזה): {prevPeople.map(c=><button key={c.name} className="lnk" style={{marginInlineEnd:8}} onClick={()=>setClient(cs=>[...cs.filter(x=>x.name.trim()||(x.full||'').trim()),{...c}])}>+ {c.full||c.name}</button>)}</p>}
          <div className="row"><button className="btn btn-ghost btn-sm" onClick={()=>setClient(cs=>[...cs,{name:'',gender:''}])}>+ דובר נוסף</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setMoreSp(!spExtra)} title="תיאור חופשי, סדר הדיבור ותווית בתמליל">{spExtra?'פחות פרטים':'עוד פרטים לכל דובר'}</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPaste(paste==null?'':null)} title="מדביקים רשימת נוכחים מפרוטוקול קודם, שורה לכל אחד">הדבקת רשימה</button>
            <label className="btn btn-ghost btn-sm" title="קובץ וורד עם שמות הדוברים בהקלטה, שורה או שורה בטבלה לכל אחד">העלאת קובץ וורד עם השמות<input type="file" accept=".docx,.txt" hidden onChange={onPeopleFile}/></label></div>
          <datalist id="roleSuggest">{ROLE_SUGGEST.map(r=><option key={r} value={r}/>)}</datalist>
          {paste!=null&&<div style={{marginTop:6}}>
            <textarea rows={6} style={{width:'100%'}} value={paste} onChange={e=>setPaste(e.target.value)} autoFocus
              placeholder={'שורה לכל משתתף, למשל:\nמר אלי דוקורסקי- ראש העיר\nעו"ד מימון פאר- חבר מועצה'}/>
            <div className="row"><button className="btn btn-primary btn-sm" onClick={addPasted}>הוספה לרשימה</button></div></div>}
          <details style={{marginTop:10}} open={!!(ctx.type||ctx.notes||sheet||rng.length)}>
            <summary style={{cursor:'pointer',fontWeight:600}}>אפשרויות מתקדמות: סוג שיחה, רמזים, תמלול חלקי ודף מקליט</summary>
          <ConvContext ctx={ctx} setCtx={setCtx} onAddRoles={t=>setClient(cs=>[...cs.filter(c=>c.name.trim()||(c.role||'').trim()||(c.desc||'').trim()),...t.roles.filter(r=>!cs.some(c=>(c.role||'').trim()===r.role)).map(r=>({name:'',gender:genderOfRole(r.role),role:r.role,desc:r.desc}))])}/>
          <div className="row" style={{marginTop:8}}><RangeInputs ranges={[]} onChange={setRng}/></div>
          <RecorderSheetInput sheet={sheet} setSheet={setSheet} client={client}
            onPeople={list=>{const cur=client.filter(c=>c.name.trim()||(c.full||'').trim());const add=list.filter(n=>!cur.some(c=>c.name.trim()===n||(c.full||'').includes(n))).map(n=>meeting?{...(personOf(n)||{name:n}),full:n,autoName:true}:{name:n,gender:''});setClient([...cur,...add]);}}/>
          </details>
        </div>
        <div className="card">
          <h2><span className="step">4</span> שיוך הדוברים</h2>
          {raw.trim()&&<SmartPanel raw={raw} client={client} ctx={ctx} sheet={sheet} folder={fo} spFixes={settings.spFixes}
            onApply={(r,m,sum)=>{setRaw(r);setManual(m);setSmartSum(sum);}} onUndo={o=>{setRaw(o);setManual({});setSmartSum(null);}}/>}
          {!rows.length?<p className="empty">אחרי שתדביקי את הפלט, יופיעו כאן הדוברים שזוהו בו.</p>:
          <table><thead><tr><th>בפלט</th><th>מה נאמר</th><th>שם בתמליל</th><th>מין</th></tr></thead><tbody>
            {rows.map(r=>(
              <tr key={r.orig}>
                <td style={{whiteSpace:'nowrap'}}>{r.orig}<small className="cnt" style={{display:'block'}}>{r.count} שורות</small></td>
                <td className="ex" style={{maxWidth:200}}>{samples[r.orig]||''}<RowListenBtn id={r.orig} win={wins[r.orig]} L={listenL} onPickAudio={attachAudio}/></td>
                <td>
                  {names.length?
                    <select value={r.name} onChange={e=>pickName(r.orig,e.target.value)} className={r.name&&!manual[r.orig]?'suggested':''} style={{width:'100%'}}>
                      <option value="">{r.gender==='f'?'דוברת ללא שם':'דובר ללא שם'}</option>
                      {names.map(c=><option key={c.name} value={c.name.trim()}>{c.name.trim()}</option>)}
                    </select>
                    :<input type="text" value={r.name} placeholder="דובר ללא שם" onChange={e=>setManual(m=>({...m,[r.orig]:{name:e.target.value,gender:r.gender}}))}/>}
                  {r.why&&<small className="sp-ev">{r.sure?'':'כנראה: '}{r.why}</small>}{r.name&&!r.sure&&<button type="button" className="btn btn-sm" style={{marginTop:4}} onClick={()=>pickName(r.orig,r.name)} title="שמעתי, זה הוא">✓ זה {r.name}, לאשר</button>}
                </td>
                <td><select value={r.gender} onChange={e=>setManual(m=>({...m,[r.orig]:{name:r.name,gender:e.target.value}}))}>
                  <option value="">לא ידוע</option><option value="m">דובר</option><option value="f">דוברת</option></select></td>
              </tr>))}
          </tbody></table>}
          <div className="row">
            <button className="btn btn-run" onClick={()=>{const miss=missingClientJob(folder,jobNo);if(miss){setErr(miss);return;}if(!raw.trim()&&!audio){go();return;}setErr('');setShowSum(true);}} disabled={busy}>{busy?'מעבדת...':!raw.trim()&&audio?'פתיחת מסך העבודה לתמלול מההתחלה':'עיבוד ופתיחת מסך העבודה'}</button>
          </div>
          {onCancel&&<div className="row"><button className="btn btn-ghost btn-sm" onClick={onCancel}>חזרה לרשימת העבודות</button></div>}
          {err&&<p className="err">{err}</p>}
        </div>
      </div>
      {showSum&&<RecSummary raw={raw} rows={rows} names={names} prevNames={prevPeople.map(c=>c.name)} duration={audio?audio.duration:null} busy={busy}
        folders={folders} folderId={folder} absent={absent} audioFile={audio?audio.file:null} onPickAudio={attachAudio} smartCheck={smartSum&&smartSum.check}
        onPick={pickName} onAddName={addNameFor} onAbsent={markAbsent} onFolder={moveToFolder}
        onGo={async()=>{await go();setShowSum(false);}} onBack={()=>setShowSum(false)}/>}
    </div>
  );
}

/* מה התיקייה קובעת: דף ייצוא, סוג תמלול, שדות */
export function folderSummary(f,tpls,settings){
  if(!f)return '';
  const t=f.template?(f.template==='plain'?'דף פשוט':((tpls.find(x=>x.id===f.template)||{}).name||'דף שנבחר')):'ברירת המחדל';
  const n=Object.values(f.vars||{}).filter(v=>v&&String(v).trim()).length;
  return 'דף ייצוא: '+t+' · '+(f.kind==='meeting'?'ישיבות':'שיחה רגילה')+(n?' · '+n+' שדות מולאו':'');
}

/* ---------- רשימת העבודות, לפי תיקיות ---------- */
export function FolderForm({init,onSave,onCancel,settings}){
  const [name,setName]=useState(init?init.name:'');
  const [order,setOrder]=useState(init?init.order||'':'');
  const [tpl,setTpl]=useState(init?init.template||'':'');
  const [tpls,setTpls]=useState([]);
  useEffect(()=>{listTemplates().then(setTpls).catch(()=>{});},[]);
  const [vars,setVars]=useState(init&&init.vars||{});
  const fields=useTemplateFields(settings,tpl||settings.defaultTemplate||null);
  const [kind,setKind]=useState(init&&init.kind||'');
  const [due,setDue]=useState(init&&init.due||'');
  const [roleLabels,setRoleLabels]=useState(!!(init&&init.roleLabels));
  const [roster,setRoster]=useState((init&&init.roster)||[]);
  const [types,setTypes]=useState(((init&&init.meetingTypes)||[]).join('\n'));
  const [note,setNote]=useState((init&&init.note)||'');
  const save=()=>onSave({note:note.trim()||undefined,roster:roster.length?roster:undefined,meetingTypes:parseTypes(types).length?parseTypes(types):undefined,name:name.trim(),order:order.trim(),template:tpl||undefined,vars,kind:kind||undefined,due:due||undefined,roleLabels:roleLabels||undefined});
  return (
    <div className="row folder-form">
      <input className="search" style={{flex:2,minWidth:160}} placeholder="שם התיקייה, למשל שם הלקוח" value={name} autoFocus onChange={e=>setName(e.target.value)}/>
      <input className="search" style={{flex:1,minWidth:110}} placeholder="מספר הזמנה" value={order} onChange={e=>setOrder(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&name.trim())save();}}/>
      {tpls.length>0&&<select className="search" style={{minWidth:130}} value={tpl} onChange={e=>setTpl(e.target.value)} title="דף הייצוא לתיקייה">
        <option value="">דף ייצוא: ברירת המחדל</option>{tpls.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}
      <select className="search" style={{minWidth:120}} value={kind} onChange={e=>setKind(e.target.value)} title="סוג התמלול לעבודות בתיקייה">
        <option value="">שיחה רגילה</option><option value="meeting">ישיבות</option></select>
      <label className="due-in" title="בתמליל יופיע התפקיד (התובע, השופט א') ולא השם"><input type="checkbox" checked={roleLabels} onChange={e=>setRoleLabels(e.target.checked)}/> תפקיד במקום שם</label>
      <label className="due-in" title="תאריך יעד למסירה (לא חובה)">יעד <input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
      <button className="btn btn-primary btn-sm" disabled={!name.trim()} onClick={save}>שמירה</button>
      <button className="btn btn-ghost btn-sm" onClick={onCancel}>ביטול</button>
      <div style={{flexBasis:'100%'}}>
        <label style={{fontWeight:600}}>הקשר קבוע של הלקוח (לא חובה)</label>
        <input className="search" style={{width:'100%'}} value={note} maxLength={400} onChange={e=>setNote(e.target.value)} placeholder="למשל: בית משפט לענייני משפחה, דיוני גירושין ומשמורת"/>
        <small className="hint">נכנס אוטומטית לכל העבודות של הלקוח: בבדיקת העברית של Claude (כתיב ומין דקדוקי לפי ההקשר) ובשיוך הדוברים.</small></div>
      {kind==='meeting'&&<div style={{flexBasis:'100%'}}>
        <label style={{fontWeight:600}}>סוגי ישיבות של הלקוח (שורה לכל סוג)</label>
        <textarea rows={3} style={{width:'100%'}} value={types} onChange={e=>setTypes(e.target.value)} placeholder={'ישיבת דירקטוריון\nוועדת כספים\nוועדת ביקורת'}/>
        <small className="hint">בעבודה חדשה בוחרים מהרשימה את סוג הישיבה, והוא נכנס לדף הייצוא אם יש בו שדה "סוג ישיבה".</small></div>}
      <details style={{flexBasis:'100%'}} open={roster.length>0}>
        <summary style={{cursor:'pointer',fontWeight:600}}>רשימת משתתפים של הלקוח ({roster.length}): שם ותפקיד</summary>
        <p className="hint" style={{margin:'4px 0'}}>נשמרת ללקוח ומוצגת בכל עבודה חדשה שלו. שום דבר לא נכנס לבד: בכל ישיבה מסמנים מי נוכח.</p>
        <RosterEditor roster={roster} onChange={setRoster}/>
      </details>
      {fields.length>0&&<div style={{flexBasis:'100%'}}>
        <p className="hint" style={{margin:'6px 0 0'}}>שדות של דף הייצוא, לכל העבודות בתיקייה (בעבודה עצמה אפשר לשנות):</p>
        <FieldsForm fields={fields} own={vars} onCommit={setVars}/></div>}
    </div>
  );
}
