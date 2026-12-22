'use client';
// מסך אחד לכל קיצורי המקלדת: רואים את כולם, משנים כל אחד, ומקבלים הודעה על קיצור שכבר תפוס.
import {useEffect,useState} from 'react';
import {SHORTCUTS,FIXED,combosOf,defaultsOf,isCustom,conflicts,takenBy,comboOf,showCombo} from '../lib/shortcuts.js';

export default function ShortcutsCard({settings,setSettings}){
  const [grab,setGrab]=useState(null); // {id,add}
  const [msg,setMsg]=useState('');
  const set=(id,list)=>{
    const sc={...(settings.shortcuts||{})};
    const same=list.length===defaultsOf(id,settings).length&&list.every((c,i)=>c===defaultsOf(id,settings)[i]);
    if(same)delete sc[id];else sc[id]=list;
    setSettings({shortcuts:sc});
  };
  useEffect(()=>{
    if(!grab)return;
    const h=e=>{
      e.preventDefault();e.stopPropagation();
      if(e.key==='Escape'){setGrab(null);setMsg('');return;}
      const c=comboOf(e);if(!c)return; // מקש מקשר בלבד: ממשיכים לחכות
      const who=takenBy(settings,grab.id,c);
      if(who){setMsg(`${showCombo(c)} כבר משמש ל"${who}". לא שונה. אפשר ללחוץ על מקש אחר, או Esc לביטול.`);return;}
      const cur=combosOf(settings,grab.id);
      set(grab.id,grab.add?[...cur.filter(x=>x!==c),c]:[c]);
      setGrab(null);setMsg('');
    };
    window.addEventListener('keydown',h,true);return ()=>window.removeEventListener('keydown',h,true);
    // eslint-disable-next-line
  },[grab,settings]);
  const dup=conflicts(settings);
  const groups=[...new Set(SHORTCUTS.map(s=>s[2]))];
  return (
    <div className="card">
      <h2>קיצורי מקלדת</h2>
      <p className="hint">כל הקיצורים במקום אחד. "החלפה" שומרת מקש חדש במקום הישן, "הוספה" נותנת לפעולה עוד מקש. קיצור שכבר תפוס לא נשמר, ואת מקבלת הודעה. ברירות המחדל הן אלה שהתרגלת אליהן.</p>
      {Object.keys(dup).length>0&&<p className="err">יש קיצורים כפולים: {Object.entries(dup).map(([c,l])=>`${showCombo(c)} (${l.join(' + ')})`).join('; ')}. רק אחד מהם יפעל.</p>}
      {msg&&<p className="err">{msg}</p>}
      {groups.map(g=><div key={g}>
        <h3 style={{marginTop:14}}>{g}</h3>
        {SHORTCUTS.filter(s=>s[2]===g).map(([id,label])=>{
          const list=combosOf(settings,id),on=grab&&grab.id===id;
          return <div key={id} className="param"><span><b>{label}</b>{isCustom(settings,id)&&<span className="badge b-flag" style={{marginRight:6}}>שונה</span>}</span>
            <span style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center'}}>
              {list.length?list.map(c=><kbd key={c} dir="ltr" style={{padding:'1px 6px',border:'1px solid #bbb',borderRadius:4,background:'#f6f6f6'}}>{showCombo(c)}
                <button className="btn btn-ghost btn-sm" title="הסרה" onClick={()=>set(id,list.filter(x=>x!==c))} style={{padding:'0 4px',marginRight:2}}>×</button></kbd>):<small>ללא</small>}
              {on?<b>לחצי על הצירוף החדש...</b>:<>
                <button className="btn btn-ghost btn-sm" onClick={()=>{setMsg('');setGrab({id,add:false});}}>החלפה</button>
                <button className="btn btn-ghost btn-sm" onClick={()=>{setMsg('');setGrab({id,add:true});}}>הוספה</button>
                {isCustom(settings,id)&&<button className="btn btn-ghost btn-sm" onClick={()=>{const sc={...(settings.shortcuts||{})};delete sc[id];setSettings({shortcuts:sc});}}>איפוס</button>}</>}
            </span></div>;})}
      </div>)}
      <h3 style={{marginTop:14}}>קבועים (לא ניתנים לשינוי)</h3>
      {FIXED.map(([c,l])=><div key={c} className="param"><span><b>{l}</b></span><kbd dir="ltr">{showCombo(c)}</kbd></div>)}
      <div className="param"><span><b>טאב, Enter, Esc ועוד מקשי הכתיבה</b><small>האות ואז Tab קובעים דובר, Tab פעמיים ממשיך אותו דובר, ו-Enter פותח פסקה</small></span></div>
    </div>
  );
}
