'use client';
import {OPTIONS} from '../lib/files.js';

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
