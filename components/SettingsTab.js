'use client';
import {OPTIONS} from '../lib/files.js';
import {runPipeline,stripAll,DEFAULT_PARAMS} from '../lib/engine.js';
import {useEffect,useState} from 'react';
import {useAutocorrect,upsertAutocorrect,deleteAutocorrect,readAcFile} from '../lib/autocorrect.js';
import {triggerDL} from '../lib/files.js';
import {TYPING_RULES,typingOf,tagsOf,DEFAULT_TIME_EXCEPTIONS} from '../lib/typing.js';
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
  const cur=settings.theme||'classic';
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
function TypingCard({settings,setSettings}){
  const T=typingOf(settings);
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
      <div className="param"><span><b>גלילה אחרי ההקלטה</b><small>הפסקה שמושמעת נגללת למרכז, אבל לא בזמן שאת מקלידה</small></span>
        <input type="checkbox" checked={!!P.autoScroll} onChange={e=>setP({autoScroll:e.target.checked})}/></div>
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

export default function SettingsTab({settings,setSettings}){
  const opts=settings.opts||{};
  const setOpt=(id,v)=>setSettings({opts:{...opts,[id]:v}});
  function loadLogo(ev){
    const file=ev.target.files[0];ev.target.value='';if(!file)return;
    const rd=new FileReader();
    rd.onload=()=>{const img=new Image();img.onload=()=>setSettings({logo:{b64:rd.result.split(',')[1],ext:file.type==='image/png'?'png':'jpeg',w:img.naturalWidth,h:img.naturalHeight}});img.src=rd.result;};
    rd.readAsDataURL(file);
  }
  const [tplErr,setTplErr]=useState('');
  function loadTemplate(ev){
    const file=ev.target.files[0];ev.target.value='';if(!file)return;setTplErr('');
    if(file.size>3*1048576){setTplErr('הקובץ גדול מ-3MB. כדאי לשמור אותו מחדש עם תמונה קטנה יותר.');return;}
    const rd=new FileReader();
    rd.onload=()=>setSettings({template:{name:file.name,b64:rd.result.split(',')[1]}});
    rd.readAsDataURL(file);
  }
  const pct=k=><input type="number" className="numin" min={0} max={100} value={Math.round((settings[k]||0)*100)}
    onChange={e=>setSettings({[k]:Math.max(0,Math.min(100,+e.target.value))/100})}/>;

  const prm={...DEFAULT_PARAMS,...(settings.params||{})};
  const setPrm=(k,v)=>setSettings({params:{...(settings.params||{}),[k]:v}});
  const changed=Object.keys(DEFAULT_PARAMS).filter(k=>prm[k]!==DEFAULT_PARAMS[k]);
  let sample='';
  try{sample=runPipeline(SAMPLE,{opts:{...opts,optKw:false,optForeign:false},params:prm,year:'2026'}).lines
    .map(l=>(l.speaker?l.speaker+': ':'')+stripAll(l.content)).join('\n');}catch(e){sample='';}

  return (
    <div className="wrap">
      <div className="col">
        <div className="card">
          <h2>אפשרויות התיקון</h2>
          <p className="hint">נשמר אוטומטית ומשותף לכל המחשבים שלך.</p>
          {OPTIONS.map(([id,b,s])=>(
            <label key={id} className="opt"><input type="checkbox" checked={opts[id]!==false} onChange={e=>setOpt(id,e.target.checked)}/>
              <span><b>{b}</b><small>{s}</small></span></label>))}
        </div>
      </div>
      <div className="col">
        <PlayerCard settings={settings} setSettings={setSettings}/>
        <ThemeCard settings={settings} setSettings={setSettings}/>
        <AutoCorrectCard settings={settings} setSettings={setSettings}/>
        <TypingCard settings={settings} setSettings={setSettings}/>
        <div className="card">
          <h2>ניסוח הכללים</h2>
          <p className="hint">כאן משנים איך כל כלל כותב. ברירת המחדל היא כללי הבית, ושינוי חל על כל תמליל מהרגע הזה. לכבות כלל שלם עושים ברשימה שמימין.</p>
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
        <div className="card">
          <h2>דף הלוגו לייצוא</h2>
          <p className="hint">מעלים את קובץ ה-Word של דף הלוגו (docx או dotx). הקובץ שיורד ייבנה עליו, עם הלוגו, הכותרות, השוליים, הגופנים ומספרי העמודים שלו. אם כתוב בדף {'{{תמליל}}'}, התמליל ייכנס בדיוק שם. אחרת הוא ייכנס בגוף הדף.</p>
          <div className="row" style={{marginTop:0}}>
            {settings.template?<span className="badge b-auto">בשימוש: {settings.template.name}</span>:<span className="badge b-off">אין דף לוגו, הייצוא לפי ההגדרות שלמטה</span>}
            <label className="btn btn-primary btn-sm">{settings.template?'החלפת הקובץ':'העלאת דף לוגו'}<input type="file" accept=".docx,.dotx" hidden onChange={loadTemplate}/></label>
            {settings.template&&<button className="btn btn-danger btn-sm" onClick={()=>setSettings({template:null})}>הסרה</button>}
          </div>
          {tplErr&&<p className="err">{tplErr}</p>}
        </div>
        <div className="card" style={settings.template?{opacity:.55}:null}>
          <h2>תבנית קובץ ה־Word{settings.template?' (לא בשימוש כשיש דף לוגו)':''}</h2>
          <div className="full"><label className="lbl">כותרת עליונה</label><input type="text" value={settings.hdr} onChange={e=>setSettings({hdr:e.target.value})}/></div>
          <div className="full"><label className="lbl">כותרת תחתונה (מספור העמודים מתווסף לבד)</label><input type="text" value={settings.ftr} onChange={e=>setSettings({ftr:e.target.value})}/></div>
          <div className="row">
            {settings.logo&&<img alt="לוגו" style={{maxHeight:48,maxWidth:160,border:'1px solid var(--line)',borderRadius:6,padding:3}} src={'data:image/'+settings.logo.ext+';base64,'+settings.logo.b64}/>}
            <label className="btn btn-ghost btn-sm">העלאת לוגו<input type="file" accept="image/png,image/jpeg" hidden onChange={loadLogo}/></label>
            {settings.logo&&<button className="btn btn-danger btn-sm" onClick={()=>setSettings({logo:null})}>הסרת לוגו</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
