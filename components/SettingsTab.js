'use client';
import {OPTIONS} from '../lib/files.js';
import {runPipeline,stripAll,DEFAULT_PARAMS} from '../lib/engine.js';
import {useEffect,useState} from 'react';
import {useAutocorrect,upsertAutocorrect,deleteAutocorrect,readAcFile} from '../lib/autocorrect.js';
import {triggerDL} from '../lib/files.js';
import {TYPING_RULES,typingOf,tagsOf,DEFAULT_TIME_EXCEPTIONS} from '../lib/typing.js';
import {numStylesOf} from '../lib/numbers.js';
import {forgetFields} from '../lib/fields.js';
import {useTemplateFields} from './FieldsForm.js';
import {listTemplates,addTemplate,renameTemplate,replaceTemplateFile,deleteTemplate,readDocxFile,MISSING} from '../lib/templates.js';
import {PLACEHOLDERS} from '../lib/template.js';
import {DEFAULT_PLAYER,ACTIONS,PEDAL_NAMES,connectPedal,autoConnectPedal,onPedal,onPedalStatus,pedalSupported} from '../lib/pedal.js';

// החלפה אוטומטית בזמן הקלדה
function AutoCorrectCard({settings,setSettings}){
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

// ערכת עיצוב
export const THEMES=[['classic','מקורי','כחול כהה עם פס כתום'],['calm','שקט','בהיר ולבן, כחול אחד'],['brand','כחול הלוגו','פס כחול אחד, הנגן באותו כחול'],['night','לילה','כהה ורך לעיניים']];
function ThemeCard({settings,setSettings}){
  const cur=settings.theme||'brand';
  return (
    <div className="card">
      <h2>עיצוב</h2>
      <div className="themes">
        {THEMES.map(([k,l,d])=>(
          <button key={k} className={'theme-opt'+(cur===k?' on':'')} onClick={()=>setSettings({theme:k})}>
            <span className={'sw sw-'+k}/><b>{l}</b><small>{d}</small></button>))}
      </div>
    </div>
  );
}

// כללי הקלדה כלליים ותגיות
// צורות מספרים שנלמדו מהתיקונים: "שלוש נקודה שלוש" ← 3.3, ומילים שאחריהן מספר תמיד בספרות
function NumStyles({settings,setSettings}){
  const st=numStylesOf(settings);
  const [add,setAdd]=useState('');
  const save=patch=>setSettings({numStyles:{...(settings.numStyles||{}),...patch}});
  const remove=w=>save({after:st.after.filter(x=>x!==w),removed:[...(st.removed||[]).filter(x=>x!==w),w]});
  const addWord=()=>{const w=add.trim();if(!w||st.after.includes(w))return setAdd('');save({after:[...st.after,w],removed:(st.removed||[]).filter(x=>x!==w)});setAdd('');};
  return (<>
    <h3 style={{marginTop:14}}>צורות מספרים</h3>
    <p className="hint">המערכת לומדת מהתיקונים שלך: כשאת כותבת "סעיף 3" במקום "סעיף שלוש", מעכשיו כל מספר אחרי "סעיף" נכתב בספרות, גם בתמליל הפתוח וגם בקבצים הבאים.</p>
    <label className="opt"><input type="checkbox" checked={st.dotted!==false} onChange={e=>save({dotted:e.target.checked})}/><span>מספר עם נקודה: "שלוש נקודה שלוש" ← 3.3, "אחת נקודה ארבע" ← 1.4</span></label>
    <div><small>מספר אחרי המילים האלה נכתב תמיד בספרות (סעיף חמש ← סעיף 5):</small></div>
    <div className="numsty-list">
      {st.after.map(w=><span key={w} className="chip">{w}<button title="הסרה" onClick={()=>remove(w)}>✕</button></span>)}
      <input type="text" value={add} placeholder="מילה נוספת" style={{width:110}} onChange={e=>setAdd(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addWord();}}/>
      <button className="btn btn-ghost btn-sm" onClick={addWord}>הוספה</button>
    </div>
  </>);
}

function TypingCard({settings,setSettings}){
  const {styles:_st,...T}=typingOf(settings);
  const tags=tagsOf(settings);
  const setTags=(k,txt)=>setSettings({tags:{...tags,[k]:txt.split('\n').map(x=>x.trim().replace(/^\(|\)$/g,'')).filter(Boolean)}});
  return (
    <div className="card">
      <h2>כללי הקלדה ותגיות</h2>
      <p className="hint">תיקונים קטנים שקורים לבד בזמן ההקלדה, במסך העבודה ובסקירה. Ctrl+Z מבטל כל תיקון.</p>
      {TYPING_RULES.map(([k,label])=>(
        <label key={k} className="opt"><input type="checkbox" checked={T[k]} onChange={e=>setSettings({typing:{...T,[k]:e.target.checked}})}/><span>{label}</span></label>))}
      {T.times&&<label style={{display:'block',marginTop:6}}><small>ביטויים שלא יהפכו לשעה (אלא אם מוסיפים י, ע או פ בסוף). שורה לכל ביטוי</small>
        <textarea rows={3} style={{width:'100%'}} defaultValue={(T.timeExceptions||DEFAULT_TIME_EXCEPTIONS).join('\n')}
          onBlur={e=>setSettings({typing:{...T,timeExceptions:e.target.value.split('\n').map(x=>x.trim()).filter(Boolean)}})}/></label>}
      <NumStyles settings={settings} setSettings={setSettings}/>
      <h3 style={{marginTop:14}}>תגיות</h3>
      <p className="hint">מופיעות בצד מסך העבודה ונכנסות לתמליל בסוגריים. שורה לכל תגית. Alt+1 עד Alt+9 מכניסים את תשע הראשונות.</p>
      <div className="row" style={{alignItems:'flex-start'}}>
        <label style={{flex:1}}><small>תגיות אירוע (צוחקים, רעשי רקע)</small>
          <textarea rows={8} style={{width:'100%'}} defaultValue={tags.block.join('\n')} onBlur={e=>setTags('block',e.target.value)}/></label>
        <label style={{flex:1}}><small>תגיות בתוך משפט (צוחק, נאנח)</small>
          <textarea rows={8} style={{width:'100%'}} defaultValue={tags.inline.join('\n')} onBlur={e=>setTags('inline',e.target.value)}/></label>
      </div>
    </div>
  );
}

// הגדרות הנגן והפדל
function PlayerCard({settings,setSettings}){
  const P={...DEFAULT_PLAYER,...(settings.player||{})};
  const setP=patch=>setSettings({player:{...(settings.player||{}),...patch}});
  const [st,setSt]=useState({connected:false});
  const [last,setLast]=useState(null);
  const [err,setErr]=useState('');
  const [grab,setGrab]=useState(null);
  useEffect(()=>{autoConnectPedal();const a=onPedalStatus(setSt);const b=onPedal(e=>{if(e.type==='down')setLast(e.bit);});return ()=>{a();b();};},[]);
  useEffect(()=>{
    if(!grab)return;
    const h=e=>{e.preventDefault();setP({keys:{...P.keys,[grab]:e.key}});setGrab(null);};
    window.addEventListener('keydown',h,{once:true});return ()=>window.removeEventListener('keydown',h);
    // eslint-disable-next-line
  },[grab]);
  const bits=[...new Set([1,2,4,...Object.keys(P.pedalMap).map(Number),...(last?[last]:[])])].sort((a,b)=>a-b);
  return (
    <div className="card">
      <h2>הקלטה ופדל</h2>
      <p className="hint">הפדל מתחבר ישירות לכרום או ל-Edge. מחברים פעם אחת, ומאז הוא מתחבר לבד. אם התוכנה של השותפה פתוחה ותופסת את הפדל, צריך לסגור אותה בזמן העבודה כאן.</p>
      <div className="row" style={{marginTop:0}}>
        {st.connected?<span className="badge b-auto">מחובר: {st.name}</span>:<span className="badge b-off">לא מחובר</span>}
        {pedalSupported()?<>
          <button className="btn btn-primary btn-sm" onClick={()=>connectPedal().catch(e=>setErr(e.message))}>חיבור פדל Infinity</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>connectPedal(true).catch(e=>setErr(e.message))}>פדל אחר</button></>
          :<span className="err">הדפדפן הזה לא תומך בפדל. צריך כרום או Edge.</span>}
      </div>
      {st.connected&&<p className="hint" style={{marginTop:8}}>לחצי על כל רגל כדי לבדוק: {last?<b>נלחצה {PEDAL_NAMES[last]||('רגל '+last)}</b>:'עוד לא נלחצה רגל'}</p>}
      {err&&<p className="err">{err}</p>}
      {bits.map(b=>(
        <div key={b} className="param"><span><b>{PEDAL_NAMES[b]||('רגל '+b)}</b>{last===b&&<span className="badge b-auto" style={{marginRight:6}}>נלחצה עכשיו</span>}</span>
          <select value={P.pedalMap[b]||'none'} onChange={e=>setP({pedalMap:{...P.pedalMap,[b]:e.target.value}})}>
            {ACTIONS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>))}
      <div className="param"><span><b>רגל ההפעלה</b><small>לחיצה מפעילה ועוצרת, או מתנגן רק כל עוד הרגל לחוצה</small></span>
        <select value={P.playMode} onChange={e=>setP({playMode:e.target.value})}><option value="toggle">לחיצה מפעילה ועוצרת</option><option value="hold">מתנגן כל עוד לחוצה</option></select></div>
      <div className="param"><span><b>חזרה אחורה בכל עצירה</b><small>בשניות. 0 = בלי חזרה</small></span>
        <input type="number" className="numin" min={0} max={10} step={0.5} value={P.backOnPause} onChange={e=>setP({backOnPause:Math.max(0,Math.min(10,+e.target.value||0))})}/></div>
      <div className="param"><span><b>קפיצה ברגל קדימה ואחורה</b><small>בשניות. רגל לחוצה ממשיכה לקפוץ</small></span>
        <input type="number" className="numin" min={1} max={30} step={1} value={P.pedalStep} onChange={e=>setP({pedalStep:Math.max(1,Math.min(30,+e.target.value||3))})}/></div>
      <div className="param"><span><b>לחיצה על מילה בתמליל</b><small>Ctrl ולחיצה, או לחיצה על מספר השורה, תמיד מקפיצים את ההקלטה לשם</small></span>
        <select value={P.clickSeek||'ctrl'} onChange={e=>setP({clickSeek:e.target.value})}>
          <option value="ctrl">רק עם Ctrl</option><option value="paused">מקפיצה כשההקלטה עצורה</option><option value="always">תמיד מקפיצה</option></select></div>
      <div className="param"><span><b>גלילה אחרי ההקלטה</b><small>הפסקה שמושמעת נגללת לקו הכתיבה (או למרכז), אבל לא בזמן שאת מקלידה</small></span>
        <input type="checkbox" checked={!!P.autoScroll} onChange={e=>setP({autoScroll:e.target.checked})}/></div>
      <div className="param"><span><b>קו כתיבה קבוע</b><small>השורה שמקלידים בה, והפסקה שמושמעת, נשארות בגובה הזה במסך (באחוזים מלמעלה). 0 מכבה. אפשר גם לגרור את הסימן ▸ בצד הדף</small></span>
        <input type="number" className="numin" min={0} max={85} step={5} value={P.focusLine??40} onChange={e=>setP({focusLine:Math.max(0,Math.min(85,+e.target.value||0))})}/></div>
      <p className="hint" style={{marginTop:12}}>מקשים במקום פדל, או אם תוכנת הפדל ממפה אותו למקשים. לוחצים על הכפתור ואז על המקש הרצוי.</p>
      {[['play','הפעלה ועצירה'],['back','אחורה'],['fwd','קדימה']].map(([k,l])=>(
        <div key={k} className="param"><span><b>{l}</b></span>
          <button className="btn btn-ghost btn-sm" onClick={()=>setGrab(k)}>{grab===k?'לחצי על מקש...':(P.keys[k]||'ללא')}</button></div>))}
    </div>
  );
}

const SAMPLE='דוברת: בחמישה עשר בספטמבר אלפיים עשרים וחמש, בשעה שלוש וחצי, הוא אמר "אני לא חתמתי" על שנים עשר אלף שקל... [inaudible]\nדובר: [crosstalk] ממש לא!';

// כל פרמטר: מפתח, כותרת, הסבר, סוג, אפשרויות
const PARAMS=[
  ['dateSep','מפריד בתאריך','15.09.26 או 15/09/26 או 15-09-26','sel',[['.','נקודה'],['/','לוכסן'],['-','מקף']]],
  ['dateYear','שנה בתאריך','26 או 2026','sel',[[2,'שתי ספרות'],[4,'ארבע ספרות']]],
  ['datePrefixDash','מקף אחרי תחילית','ב-15.09.26 או ב15.09.26','bool'],
  ['timePad','אפס לפני שעה חד-ספרתית','03:30 או 3:30','bool'],
  ['numMin','מספרים במילים עד','עד המספר הזה כותבים במילים, מעליו בספרות. אחוזים ומיליונים תמיד בספרות','num'],
  ['thousands','פסיק אלפים','12,000 או 12000','bool'],
  ['ellipsisTo','במקום שלוש נקודות','מה נכנס במקום "..."','sel',[[',','פסיק'],['.','נקודה']]],
  ['keepExclaim','להשאיר סימן קריאה בסוף שורה','כבוי: סימן קריאה בסוף שורה הופך לנקודה','bool'],
  ['quoteChar','סימן לציטוט','במה מחליפים מירכאות של ציטוט','sel',[["'","גרש '"],['"','מירכאות "']]],
  ['unclearText','נוסח "לא ברור"','מה נכתב במקום [inaudible]','text'],
  ['crossText','נוסח "מדברים יחד"','השורה שנכנסת במקום [crosstalk]','text']
];

/* ---------- דפי ייצוא ---------- */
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
      if(!settings.defaultTemplate||!list.length)setSettings({defaultTemplate:t.id});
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
      {list===null?<p className="empty">טוענת...</p>:!list.length?<p className="empty">עוד לא הועלו דפים. בינתיים הייצוא יוצא בעיצוב הפשוט (בהגדרות שלמטה).</p>:
      <table className="tpl-table"><thead><tr><th>שם</th><th>קובץ</th><th>ברירת מחדל</th><th></th></tr></thead><tbody>
        {list.map(t=>(
          <tr key={t.id}>
            <td>{edit===t.id?<input type="text" defaultValue={t.name} autoFocus onBlur={e=>rename(t,e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.target.blur();}}/>
              :<b style={{fontWeight:500}}>{t.name}</b>}<TplFields settings={settings} id={t.id} stamp={t.file_name}/></td>
            <td className="cnt">{t.file_name}</td>
            <td><label className="radio"><input type="radio" name="deftpl" checked={def===t.id} onChange={()=>setSettings({defaultTemplate:t.id})}/> {def===t.id?'כן':''}</label></td>
            <td style={{whiteSpace:'nowrap'}}>
              <button className="btn btn-ghost btn-sm" onClick={()=>setEdit(t.id)}>שינוי שם</button>{' '}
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
          <li><b>יום בשבוע:</b> {'{{יום}}'} נותן את היום מאותו תאריך, למשל "ראשון". כך אפשר לכתוב בדף: מיום {'{{יום}}'}, {'{{תאריך עברי}}'}, {'{{תאריך לועזי}}'}.</li>
          <li><b>סעיפים והחלטות:</b> בתמליל כותבים "סעיף 1: נושא" או "החלטה סעיף מס' 1: אושר פה אחד" ולוחצים Enter. השורה הופכת לכותרת, ובייצוא היא יוצאת בסגנון "כותרת 1" או "כותרת 2" של הדף, כך שגם תוכן העניינים מתעדכן.</li>
          <li><b>שדות משלך:</b> כל שם אחר בסוגריים כפולים, כמו {'{{סוג ישיבה}}'} או {'{{מספר ישיבה}}'}, המערכת מוצאת לבד כשמעלים את הדף, ומציגה אותו למילוי בתיקייה, במסך העבודה ובסקירה. גם תווית ריקה, כמו "מספר תיק:" בלי כלום אחריה, נמצאת ומתמלאת. שדה שבשמו "תאריך" מקבל לוח תאריכים, ואם יש בשמו "עברי" הוא יוצא כתאריך עברי.</li>
          <li>בכל עבודה אפשר לבחור דף אחר במסך הסקירה, ולכל תיקייה אפשר לקבוע דף משלה.</li>
        </ul>
      </details>
    </div>
  );
}

const SECTIONS=[
  ['export','דפי ייצוא'],
  ['typing','הקלדה והחלפה אוטומטית'],
  ['player','נגן ופדל'],
  ['rules','כללי התיקון'],
  ['learn','למידה ומילים רגישות'],
  ['look','עיצוב'],
];

export default function SettingsTab({settings,setSettings}){
  const [sec,setSec]=useState(()=>{try{return localStorage.getItem('timlul-settings-sec')||'export';}catch(e){return 'export';}});
  const go=k=>{setSec(k);try{localStorage.setItem('timlul-settings-sec',k);}catch(e){}window.scrollTo(0,0);};
  const opts=settings.opts||{};
  const setOpt=(id,v)=>setSettings({opts:{...opts,[id]:v}});
  function loadLogo(ev){
    const file=ev.target.files[0];ev.target.value='';if(!file)return;
    const rd=new FileReader();
    rd.onload=()=>{const img=new Image();img.onload=()=>setSettings({logo:{b64:rd.result.split(',')[1],ext:file.type==='image/png'?'png':'jpeg',w:img.naturalWidth,h:img.naturalHeight}});img.src=rd.result;};
    rd.readAsDataURL(file);
  }
  const pct=k=><input type="number" className="numin" min={0} max={100} value={Math.round((settings[k]||0)*100)}
    onChange={e=>setSettings({[k]:Math.max(0,Math.min(100,+e.target.value))/100})}/>;
  const prm={...DEFAULT_PARAMS,...(settings.params||{})};
  const setPrm=(k,v)=>setSettings({params:{...(settings.params||{}),[k]:v}});
  const changed=Object.keys(DEFAULT_PARAMS).filter(k=>prm[k]!==DEFAULT_PARAMS[k]);
  let sample='';
  if(sec==='rules')try{sample=runPipeline(SAMPLE,{opts:{...opts,optKw:false,optForeign:false},params:prm,year:'2026'}).lines
    .map(l=>(l.speaker?l.speaker+': ':'')+stripAll(l.content)).join('\n');}catch(e){sample='';}

  return (
    <div className="settings">
      <nav className="set-nav">
        {SECTIONS.map(([k,l])=><button key={k} className={sec===k?'on':''} onClick={()=>go(k)}>{l}</button>)}
        <p className="tip">הכול נשמר לבד ומשותף לכל המחשבים שלך.</p>
      </nav>
      <div className="set-body">
        {sec==='export'&&<>
          <TemplatesCard settings={settings} setSettings={setSettings}/>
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
        </>}
        {sec==='typing'&&<>
          <AutoCorrectCard settings={settings} setSettings={setSettings}/>
          <TypingCard settings={settings} setSettings={setSettings}/>
        </>}
        {sec==='player'&&<PlayerCard settings={settings} setSettings={setSettings}/>}
        {sec==='rules'&&<>
          <div className="card">
            <h2>מה המערכת מתקנת בפלט של תוכנת התמלול</h2>
            {OPTIONS.map(([id,b,sm])=>(
              <label key={id} className="opt"><input type="checkbox" checked={opts[id]!==false} onChange={e=>setOpt(id,e.target.checked)}/>
                <span><b>{b}</b><small>{sm}</small></span></label>))}
          </div>
          <div className="card">
            <h2>ניסוח הכללים</h2>
            <p className="hint">כאן משנים איך כל כלל כותב. ברירת המחדל היא כללי הבית, ושינוי חל על כל תמליל מהרגע הזה.</p>
            {PARAMS.map(([k,b,sm,type,choices])=>(
              <div key={k} className="param">
                <span><b>{b}</b>{prm[k]!==DEFAULT_PARAMS[k]&&<span className="badge b-flag" style={{marginRight:6}}>שונה</span>}<small>{sm}</small></span>
                {type==='bool'&&<input type="checkbox" checked={!!prm[k]} onChange={e=>setPrm(k,e.target.checked)}/>}
                {type==='num'&&<input type="number" className="numin" min={0} max={99} value={prm[k]} onChange={e=>setPrm(k,Math.max(0,Math.min(99,+e.target.value||0)))}/>}
                {type==='text'&&<input type="text" value={prm[k]} onChange={e=>setPrm(k,e.target.value)}/>}
                {type==='sel'&&<select value={String(prm[k])} onChange={e=>{const c=choices.find(([v])=>String(v)===e.target.value);setPrm(k,c[0]);}}>
                  {choices.map(([v,l])=><option key={String(v)} value={String(v)}>{l}</option>)}</select>}
              </div>))}
            <div className="sample"><b>דוגמה עם ההגדרות שלך:</b><br/>{sample.split('\n').map((l,i)=><div key={i}>{l}</div>)}</div>
            {changed.length>0&&<div className="row"><button className="btn btn-ghost btn-sm" onClick={()=>setSettings({params:{}})}>חזרה לכללי הבית</button></div>}
          </div>
        </>}
        {sec==='learn'&&<>
          <div className="card">
            <h2>מתי המערכת מתקנת לבד</h2>
            <p className="hint">הביטחון של טעות עולה בכל פעם שתתקני אותה, ויורד בכל פעם שאותה מילה מופיעה ותשאירי אותה.</p>
            <div className="row"><span>תיקון אוטומטי מביטחון של</span>{pct('autoConf')}<span>%, ורק אחרי</span>
              <input type="number" className="numin" min={1} value={settings.autoMin} onChange={e=>setSettings({autoMin:Math.max(1,+e.target.value||1)})}/><span>תיקונים שלך</span></div>
            <div className="row"><span>סימון לבדיקה מביטחון של</span>{pct('flagConf')}<span>%</span></div>
          </div>
          <div className="card">
            <h2>מילים רגישות לבדיקה מול ההקלטה</h2>
            <p className="hint">מילים שטעות בהן משנה משמעות. מסומנות באדום. מפרידים בפסיקים.</p>
            <textarea id="kwList" value={settings.kw} onChange={e=>setSettings({kw:e.target.value})}/>
          </div>
        </>}
        {sec==='look'&&<ThemeCard settings={settings} setSettings={setSettings}/>}
      </div>
    </div>
  );
}
