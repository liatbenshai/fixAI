'use client';
import {OPTIONS} from '../lib/files.js';
import {runPipeline,stripAll,DEFAULT_PARAMS} from '../lib/engine.js';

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
          <h2>תבנית קובץ ה־Word</h2>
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
