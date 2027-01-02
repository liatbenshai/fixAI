'use client';
import {useEffect,useMemo,useState} from 'react';
import {readParas,learnEdits,fmtTime,dateFromName,timeFromName,isoToHeb} from '../lib/doc.js';
import {foldersOf,folderForNewTemplate} from '../lib/folders.js';
import {listTemplates,addTemplate,renameTemplate,replaceTemplateFile,deleteTemplate,readDocxFile,MISSING,templateIdFor,templateB64} from '../lib/templates.js';
import {PLACEHOLDERS} from '../lib/template.js';
import {exportWord,DEFAULT_TITLE,TITLE_PRESETS,speakerLabel} from '../lib/export.js';
import {forgetFields,varsFor,inheritedVars} from '../lib/fields.js';
import {fullNamesFor,kindOf} from '../lib/names.js';
import {orderOf,folderOf,baseName,rememberLists} from '../lib/folders.js';
import FieldsForm,{useTemplateFields} from './FieldsForm.js';
import LearnedList from './LearnedList.js';
import {findIssues} from '../lib/precheck.js';
import {rangeNote} from '../lib/range.js';
import ExportParts from './ExportParts.js';
import ExportDirPicker from './ExportDirPicker.js';

// עמוד הייצוא: ייצוא העבודה הפתוחה, דפי הייצוא (תבניות) והעיצוב הפשוט
export default function ExportPage({work,settings,setSettings,rules,refreshRules,onSaveWork,goWork}){
  return (
    <div className="wrap one">
      {work?<ExportWorkCard work={work} settings={settings} setSettings={setSettings} rules={rules} refreshRules={refreshRules} onSaveWork={onSaveWork} goWork={goWork}/>
        :<div className="card"><h2>ייצוא ל-Word</h2><p className="hint">אין עבודה פתוחה. פותחים עבודה ברשימת העבודות, ואז היא מופיעה כאן לייצוא. למטה מנהלים את דפי הייצוא.</p></div>}
      <details className="adm" open={!work} style={{margin:"4px 0"}}>
        <summary style={{cursor:"pointer",fontWeight:600,fontSize:"1.05rem",padding:"10px 4px",color:"var(--primary)"}}>ניהול דפי הייצוא והעיצוב הפשוט (מעלים דף, מחליפים, קובעים ברירת מחדל)</summary>
        <div style={{marginTop:12}}>
          <TemplatesCard settings={settings} setSettings={setSettings}/>
          <PlainCard settings={settings} setSettings={setSettings}/>
        </div>
      </details>
    </div>
  );
}

function ExportWorkCard({work,settings,setSettings,rules,refreshRules,onSaveWork,goWork}){
  const [tpls,setTpls]=useState([]);
  const [msg,setMsg]=useState('');const [busy,setBusy]=useState(false);const [learned,setLearned]=useState(null);
  useEffect(()=>{listTemplates().then(setTpls).catch(()=>{});},[]);
  const m0=work.meta||{};
  const [tplOwn,setTplOwn]=useState(m0.template||'');
  const tplInherited=templateIdFor(settings,{...work,meta:{...m0,template:undefined}});
  const tplId=tplOwn||tplInherited;
  const tplFields=useTemplateFields(settings,tplId);
  const wFolder=folderOf(settings,work);
  const speakers=work.speakers||[];
  // הפסקאות של התמליל, מתוך מה שנשמר במסך העבודה
  const paras=useMemo(()=>{const d=document.createElement('div');d.innerHTML=work.html||'';return readParas(d);},[work.html]);
  const autoTitle=/\.(mp4|mov|m4v|mkv|avi|webm|wmv|mpg|mpeg)$/i.test(m0.audioName||m0.fName||'')?'תמליל סרטון וידאו':'';
  const info={recTime:m0.recTime||timeFromName(m0.audioName||m0.fName||'')||'',fName:(m0.fNameEdited&&m0.fName)||baseName(m0.audioName)||m0.fName||work.name,fLen:m0.fLen||(m0.duration?fmtTime(m0.duration,true):''),fDate:m0.fDate||(dateFromName(m0.audioName||m0.fName||'')?isoToHeb(dateFromName(m0.audioName||m0.fName||'')):''),
    order:orderOf(settings,work,m0.fOrder||''),workName:work.name,folderId:m0.folder||'',vars:varsFor(settings,work),fullNames:fullNamesFor(settings,work,speakers),
    kind:kindOf(settings,work),rangeNote:rangeNote(m0),docTitle:m0.docTitle||(wFolder&&wFolder.docTitle)||autoTitle,genders:Object.fromEntries(speakers.map(s=>[s.name,s.gender||'']))};
  function saveTitle(v0){const v=(v0||'').trim();const nv=!v||v===(autoTitle||DEFAULT_TITLE)?'':v;if(nv!==(m0.docTitle||''))onSaveWork({meta:{...(work.meta||{}),docTitle:nv||undefined}}).catch(()=>{});}
  function chooseTpl(v){setTplOwn(v);onSaveWork({meta:{...m0,template:v||undefined}}).catch(()=>{});}
  async function doExport(){
    if(busy)return;setBusy(true);setMsg('');
    try{
      const warn=await exportWord({settings,paras,templateId:tplId,info});
      let out=warn||'הקובץ ירד.';
      // ייצוא = העבודה גמורה, אז המערכת לומדת מהתיקונים כבר עכשיו
      try{
        const res=await learnEdits({rules,settings,baseline:work.baseline,learnedFrom:work.learned_from,paras,name:work.name,workId:work.id,raw:work.raw,snap:work.meta&&work.meta.spSnap});
        if(res.numStyles)setSettings(res.numStyles.patch);
        if(res.settingsPatch)setSettings(res.settingsPatch);
        if(!res.none){
          await onSaveWork({learned_from:res.learnedFrom,meta:{...m0,lastLearn:{at:new Date().toISOString(),msg:res.msg,items:(res.items||[]).slice(0,60)}}});
          await refreshRules();out+=' '+res.msg;setLearned(res.items||[]);
        }
      }catch(e){out+=' הלמידה לא נשמרה: '+e.message;}
      setMsg(out);
    }catch(e){setMsg('הייצוא נכשל: '+e.message);}
    setBusy(false);
  }
  const issues=useMemo(()=>findIssues(paras.map(p=>({body:p.text,spName:p.speaker||'',cls:p.tag?'tagline':p.h?'h'+p.h:''})),settings&&settings.opts),[paras,settings&&settings.opts]);
  const spNames=[...new Set(paras.filter(p=>p.speaker).map(p=>p.speaker))];
  const spCount=spNames.length,spGender=spCount===1?(info.genders[spNames[0]]||''):'';
  const spLine=speakerLabel(spCount,spGender);
  const words=paras.reduce((n,p)=>n+(p.text.trim()?p.text.trim().split(/\s+/).length:0),0);
  return (
    <div className="card">
      <h2>ייצוא ל-Word: {work.name}</h2>
      <p className="hint">{paras.length.toLocaleString('he-IL')} פסקאות, {words.toLocaleString('he-IL')} מילים. <button className="lnk" onClick={goWork}>חזרה למסך העבודה</button></p>
      <label className="lbl">הדף שהתמליל יוצא עליו</label>
      <select className="search" style={{width:'100%',minWidth:0}} value={tplOwn} onChange={e=>chooseTpl(e.target.value)}>
        <option value="">{'דף: '+((tpls.find(t=>t.id===tplInherited)||{}).name||(!tplInherited||tplInherited==='plain'?'עיצוב פשוט':'ברירת המחדל'))}</option>
        {tpls.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}<option value="plain">עיצוב פשוט, בלי דף</option></select>
      <label className="lbl">כותרת המסמך</label>
      <input className="search" style={{width:'100%',minWidth:0}} key={work.id+'|'+(m0.docTitle||'')} defaultValue={info.docTitle||DEFAULT_TITLE}
        onBlur={e=>saveTitle(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter')e.target.blur();}}/>
      <div style={{display:'flex',flexWrap:'wrap',gap:6,margin:'6px 0'}}>
        {TITLE_PRESETS.map(t=><button key={t} type="button" className="btn" style={{padding:'2px 10px',fontSize:'0.85em'}} onClick={()=>saveTitle(t)}>{t}</button>)}
      </div>
      <p className="tip" style={{marginTop:2}}>אפשר ללחוץ על אחת ההצעות או לכתוב כותרת אחרת, והיא תישמר עם העבודה (השורה הראשונה בדף). שורת הדוברים תהיה "{spLine}:"{spCount===1&&!spGender?' (כדי שיהיה "דוברת", מסמנים נקבה בלוח הדוברים במסך העבודה)':''}.</p>
      <p className="hint" style={{margin:'8px 0'}}>שם הקובץ: <b>{info.fName||'—'}</b> · אורך: <b>{info.fLen||'—'}</b> · מספר הזמנה: <b>{info.order||'—'}</b></p>
      {tplFields.length>0&&<FieldsForm fields={tplFields} own={m0.vars} inherited={inheritedVars(wFolder,tplFields)} from={wFolder?'התיקייה':''} dateDefault={m0.fDate||''}
        onCommit={v=>{onSaveWork({meta:{...(work.meta||{}),vars:v}}).catch(()=>{});const r=rememberLists(settings,m0.folder,v,tplFields);if(r)setSettings(r);}}/>}
      {m0.folder&&wFolder&&<ExportDirPicker folderId={m0.folder}/>}
      <button className="btn btn-primary" style={{width:'100%',marginTop:8}} disabled={busy||!paras.length} onClick={doExport}>{busy?'מכינה את הקובץ...':'הייצוא ל-Word'}</button>
      {issues.length>0&&<p className="hint" style={{marginTop:6}}>⚠ בבדיקה לפני ייצוא נמצאו {issues.length} מקומות שכדאי להעיף עליהם מבט (מספרים, תאריכים, דוברים, פיסוק). אפשר לעבור עליהם במסך העבודה, בכפתור "בדיקה לפני ייצוא".</p>}
      {msg&&<p className="hint" style={{color:'var(--primary-dark)',marginTop:6}}>{msg}</p>}
      <LearnedList items={learned||(m0.lastLearn&&m0.lastLearn.items)} open={!!learned}/>
      {!info.fLen&&<p className="hint">כדי שהאורך יתמלא לבד, צריך לפתוח את ההקלטה פעם אחת במסך העבודה.</p>}
      <details style={{marginTop:14}}>
        <summary style={{cursor:'pointer',fontWeight:600}}>ייצוא חלק מהתמליל, או מיזוג כמה עבודות לקובץ אחד</summary>
        <ExportParts work={work} settings={settings} paras={paras} info={info} templateId={tplId}/>
      </details>
    </div>
  );
}

function PlainCard({settings,setSettings}){
  function loadLogo(ev){
    const file=ev.target.files[0];ev.target.value='';if(!file)return;
    const rd=new FileReader();
    rd.onload=()=>{const img=new Image();img.onload=()=>setSettings({logo:{b64:rd.result.split(',')[1],ext:file.type==='image/png'?'png':'jpeg',w:img.naturalWidth,h:img.naturalHeight}});img.src=rd.result;};
    rd.readAsDataURL(file);
  }
  return (
<div className="card">
  <h2>עיצוב פשוט (כשלא בוחרים דף)</h2>
  <div className="full"><label className="lbl">כותרת עליונה</label><input type="text" value={settings.hdr} onChange={e=>setSettings({hdr:e.target.value})}/></div>
  <div className="full"><label className="lbl">כותרת תחתונה (מספור העמודים מתווסף לבד)</label><input type="text" value={settings.ftr} onChange={e=>setSettings({ftr:e.target.value})}/></div>
  <div className="row">
    {settings.logo&&<img alt="לוגו" style={{maxHeight:48,maxWidth:160,border:'1px solid var(--line)',borderRadius:6,padding:3}} src={'data:image/'+settings.logo.ext+';base64,'+settings.logo.b64}/>}
    <label className="btn btn-ghost btn-sm">העלאת לוגו<input type="file" accept="image/png,image/jpeg" hidden onChange={loadLogo}/></label>
    {settings.logo&&<button className="btn btn-danger btn-sm" onClick={()=>setSettings({logo:null})}>הסרת לוגו</button>}
  </div>
</div>
  );
}

function TplFields({settings,id,stamp}){
  const f=useTemplateFields(settings,id,stamp);
  if(!f.length)return null;
  return <div className="tplfields">שדות למילוי: {f.map(x=>x.name).join(', ')}</div>;
}
function TemplatesCard({settings,setSettings}){
  const [list,setList]=useState(null);
  const [err,setErr]=useState('');
  const [busy,setBusy]=useState(false);
  const [name,setName]=useState('');
  const [file,setFile]=useState(null);
  const [edit,setEdit]=useState(null);
  const load=()=>listTemplates().then(setList).catch(e=>{setList([]);setErr(e.message);});
  useEffect(()=>{load();},[]);
  // דף לוגו ישן שהועלה לפני שהיו כמה דפים: עובר לרשימה פעם אחת
  useEffect(()=>{
    if(!list||err||!settings.template||!settings.template.b64)return;
    addTemplate('דף לוגו',settings.template.name,settings.template.b64)
      .then(t=>{setSettings({template:null,defaultTemplate:settings.defaultTemplate||t.id});load();}).catch(e=>setErr(e.message));
  // eslint-disable-next-line
  },[list,err]);
  async function add(){
    if(!file)return;setBusy(true);setErr('');
    try{
      const b64=await readDocxFile(file);
      const t=await addTemplate(name.trim()||file.name.replace(/\.[^.]+$/,''),file.name,b64);
      const fp=folderForNewTemplate(foldersOf(settings),t);   // תבנית חדשה = תיקיית לקוח קבוע
      setSettings({...(!settings.defaultTemplate||!list.length?{defaultTemplate:t.id}:{}),...(fp||{})});
      setName('');setFile(null);await load();
    }catch(e){setErr(e.message);}
    setBusy(false);
  }
  async function replace(t,f){
    setErr('');try{await replaceTemplateFile(t.id,f.name,await readDocxFile(f));forgetFields(t.id);await load();}catch(e){setErr(e.message);}
  }
  async function del(t){
    if(!confirm(`למחוק את הדף "${t.name}"?`))return;
    try{await deleteTemplate(t.id);if(settings.defaultTemplate===t.id)setSettings({defaultTemplate:null});await load();}catch(e){setErr(e.message);}
  }
  // הורדת הקובץ שהועלה, כמו שהוא שמור במערכת
  async function download(t){
    setErr('');
    try{
      const b=atob(await templateB64(t.id));const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
      const url=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}));
      const a=document.createElement('a');a.href=url;a.download=t.file_name||(t.name+'.docx');document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),5000);
    }catch(e){setErr(e.message);}
  }
  async function rename(t,n){setEdit(null);if(!n.trim()||n===t.name)return;try{await renameTemplate(t.id,n.trim());await load();}catch(e){setErr(e.message);}}
  const def=settings.defaultTemplate;
  return (
    <div className="card">
      <h2>דפי ייצוא</h2>
      <p className="hint">כאן מעלים את הדפים שהתמליל יוצא עליהם: דף לוגו, דף בית משפט וכל סוג אחר. כל דף הוא קובץ Word (docx). הכי פשוט להעלות תמליל גמור שכבר נראה כמו שצריך, והמערכת תלמד ממנו את העיצוב.</p>
      <div className="upload-box">
        <b>העלאת דף חדש</b>
        <div className="row">
          <input className="search" style={{flex:1,minWidth:180}} placeholder='שם הדף, למשל "דף לוגו" או "בית משפט"' value={name} onChange={e=>setName(e.target.value)}/>
          <label className="btn btn-ghost">{file?file.name:'בחירת קובץ Word'}<input type="file" accept=".docx,.dotx" hidden onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)setFile(f);}}/></label>
          <button className="btn btn-primary" disabled={!file||busy} onClick={add}>{busy?'מעלה...':'העלאה'}</button>
        </div>
      </div>
      {err&&<p className="err">{err===MISSING?<>{MISSING}</>:err}</p>}
      {list===null?<p className="empty">טוענת...</p>:!list.length?<p className="empty">עוד לא הועלו דפים. בינתיים הייצוא יוצא בעיצוב הפשוט (בכרטיס שלמטה).</p>:
      <table className="tpl-table"><thead><tr><th>שם</th><th>קובץ</th><th>ברירת מחדל</th><th></th></tr></thead><tbody>
        {list.map(t=>(
          <tr key={t.id}>
            <td>{edit===t.id?<input type="text" defaultValue={t.name} autoFocus onBlur={e=>rename(t,e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.target.blur();}}/>
              :<b style={{fontWeight:500}}>{t.name}</b>}<TplFields settings={settings} id={t.id} stamp={t.file_name}/></td>
            <td className="cnt">{t.file_name}</td>
            <td><label className="radio"><input type="radio" name="deftpl" checked={def===t.id} onChange={()=>setSettings({defaultTemplate:t.id})}/> {def===t.id?'כן':''}</label></td>
            <td style={{whiteSpace:'nowrap'}}>
              <button className="btn btn-ghost btn-sm" onClick={()=>setEdit(t.id)}>שינוי שם</button>{' '}
              <button className="btn btn-ghost btn-sm" onClick={()=>download(t)}>הורדה</button>{' '}
              <label className="btn btn-ghost btn-sm">החלפת קובץ<input type="file" accept=".docx,.dotx" hidden onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)replace(t,f);}}/></label>{' '}
              <button className="btn btn-danger btn-sm" onClick={()=>del(t)}>מחיקה</button>
            </td>
          </tr>))}
        <tr><td><span className="cnt">בלי דף (עיצוב פשוט)</span></td><td/><td><label className="radio"><input type="radio" name="deftpl" checked={!def} onChange={()=>setSettings({defaultTemplate:null})}/> {!def?'כן':''}</label></td><td/></tr>
      </tbody></table>}
      <details className="howto"><summary>איך זה עובד ואיך מכינים דף</summary>
        <ul>
          <li><b>תמליל לדוגמה:</b> אם בקובץ יש שורות בצורה "שם הדובר:" ואחריו Tab וטקסט, המערכת לוקחת מהן את העיצוב של הכותרת, שורות הפרטים, הדוברים והטקסט, ובונה את התמליל החדש בדיוק כך.</li>
          <li><b>מקום מסומן:</b> אם כתוב בקובץ {'{{תמליל}}'}, התמליל נכנס בדיוק שם, וכל השאר נשאר כמו שהוא. זה מתאים לדף בית משפט עם כותרת קבועה.</li>
          <li><b>צורת שורת הדובר:</b> "דובר:" ואחריו טאב או רווח ואז {'{{תמליל}}'} באותה שורה, או "דובר:" בשורה אחת ו-{'{{תמליל}}'} בשורה שמתחתיה (שם הדובר בשורה נפרדת). העיצוב של השורות האלה הוא העיצוב של התמליל. אם כותבים {'{{שם מלא}}'} במקום "דובר", בתמליל יופיע השם המלא עם התפקיד.</li>
          <li><b>ברירת מחדל לשדה:</b> {'{{מקום|בית הידידות}}'} נכנס כשלא מילאת ערך. כמה שורות מפרידים ב-//. מי שרשום בשדה אחר (בעלי תפקידים, מוזמנים) לא נכנס שוב לרשימת הנוכחים, ושורה כמו "עדים:" בלי ערך יורדת.</li>
          <li><b>עיצוב סעיף והחלטה:</b> פסקה עם {'{{סעיף}}'} ופסקה עם {'{{החלטה}}'}, בסגנון שרוצים לכותרות. הן לא מופיעות בקובץ שיוצא.</li>
          <li><b>שדה של כמה שורות</b> (למשל {'{{נוכחים}}'}): בטופס השדות Enter מוסיף שורה, ובקובץ כל שורה יוצאת בפסקה משלה, באותו עיצוב (גם תבליטים).</li>
          <li><b>שדות:</b> בכל מקום בקובץ, גם בכותרת העליונה והתחתונה, אפשר לכתוב {PLACEHOLDERS.map(p=>'{{'+p+'}}').join(', ')}, והם יתמלאו לבד.</li>
          <li><b>תאריכים:</b> {'{{תאריך עברי}}'} ו-{'{{תאריך לועזי}}'} מחושבים לבד מתאריך אחד: כשהדף משתמש בהם, בטופס הייצוא מופיע שדה "תאריך ההקלטה" עם לוח תאריכים, ומיד לידו רואים את העברי והלועזי (למשל כ״ז בכסלו תשפ״ז ו-07.12.2026). אם לא בוחרים, נלקח התאריך שנשמר בעבודה, ואם אין, התאריך של היום.</li>
          <li><b>שעה:</b> {'{{שעה}}'} נותן את שעת ההקלטה (למשל 11:24), כפי שהמערכת זיהתה משם הקובץ או כפי שמילאת במסך עבודה חדשה. גם "שעה:" ריק בדף קיים מתמלא לבד.</li>
          <li><b>יום בשבוע:</b> {'{{יום}}'} נותן את היום מאותו תאריך, למשל "ראשון". כך אפשר לכתוב בדף: מיום {'{{יום}}'}, {'{{תאריך עברי}}'}, {'{{תאריך לועזי}}'}.</li>
          <li><b>סעיפים והחלטות:</b> בתמליל כותבים "סעיף 1: נושא" או "החלטה סעיף מס' 1: אושר פה אחד" ולוחצים Enter. השורה הופכת לכותרת, ובייצוא היא יוצאת בסגנון "כותרת 1" או "כותרת 2" של הדף, כך שגם תוכן העניינים מתעדכן.</li>
          <li><b>שדות משלך:</b> כל שם אחר בסוגריים כפולים, כמו {'{{סוג ישיבה}}'} או {'{{מספר ישיבה}}'}, המערכת מוצאת לבד כשמעלים את הדף, ומציגה אותו למילוי בתיקייה, במסך העבודה ובסקירה. גם תווית ריקה, כמו "מספר תיק:" בלי כלום אחריה, נמצאת ומתמלאת. שדה שבשמו "תאריך" מקבל לוח תאריכים, ואם יש בשמו "עברי" הוא יוצא כתאריך עברי.</li>
          <li>בכל עבודה אפשר לבחור דף אחר במסך הסקירה, ולכל תיקייה אפשר לקבוע דף משלה.</li>
        </ul>
      </details>
    </div>
  );
}

