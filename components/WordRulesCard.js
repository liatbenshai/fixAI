'use client';
/* כללים שכותבים במילים: משפט אחד, המערכת מבינה, מראה מה הבינה, ושומרת. אפשר לראות, לכבות ולמחוק */
import {useState} from 'react';
import {parseRule,describeRule,explainRule,newRuleId} from '../lib/textRules.js';

const EXAMPLES=['אחרי כלומר יבוא פסיק','לפני אבל פסיק','תמיד פסיקים לפני ואחרי לדעתי','המילה וואטסאפ תיכתב כך: WhatsApp'];
export default function WordRulesCard({settings,setSettings}){
  const list=settings.textRules||[];
  const [text,setText]=useState('');
  const [err,setErr]=useState('');
  const [pend,setPend]=useState(null);
  const check=()=>{
    const r=parseRule(text);
    if(r.error){setErr(r.error);setPend(null);return;}
    setErr('');setPend(r.rule);
  };
  const save=()=>{
    if(!pend)return;
    const dup=list.some(x=>describeRule(x)===describeRule(pend));
    if(dup){setErr('הכלל הזה כבר קיים ברשימה.');setPend(null);return;}
    setSettings({textRules:[...list,{...pend,id:newRuleId(),on:true}]});
    setText('');setPend(null);setErr('');
  };
  const upd=(id,patch)=>setSettings({textRules:list.map(r=>r.id===id?{...r,...patch}:r)});
  const del=id=>{if(confirm('למחוק את הכלל?'))setSettings({textRules:list.filter(r=>r.id!==id)});};
  return (<div className="card">
    <h2>כללים שאני כותבת במילים</h2>
    <p className="hint" style={{marginTop:0}}>כותבים משפט אחד בעברית, בלי קוד. המערכת מראה איך הבינה, ורק אחרי שאישרת היא שומרת. כל כלל חל על כל תמליל חדש, ובמסך העבודה בכפתורים "החלת הכללים של היום" ו"פיסוק לפי התיקונים שלי" אפשר להחיל אותו גם על תמליל פתוח.</p>
    <div className="row">
      <input className="search" style={{flex:1,minWidth:260}} placeholder="למשל: אחרי כלומר יבוא פסיק" value={text}
        onChange={e=>{setText(e.target.value);setPend(null);setErr('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();pend?save():check();}}}/>
      <button className="btn btn-primary btn-sm" onClick={check} disabled={!text.trim()}>בדיקה</button>
    </div>
    <p className="tip">דוגמאות (לחצי להעתקה): {EXAMPLES.map((x,i)=><button key={i} className="btn btn-ghost btn-sm" style={{margin:'0 4px 2px 0'}} onClick={()=>{setText(x);setPend(null);setErr('');}}>{x}</button>)}</p>
    {err&&<p className="err">{err}</p>}
    {pend&&<div className="sample"><b>הבנתי כך:</b> {describeRule(pend)}<br/><small>{explainRule(pend)}</small>
      <div className="row" style={{marginTop:6}}><button className="btn btn-primary btn-sm" onClick={save}>נכון, לשמור</button><button className="btn btn-ghost btn-sm" onClick={()=>setPend(null)}>לא, אנסח מחדש</button></div></div>}
    <h3 style={{marginTop:14}}>הכללים שלי ({list.length})</h3>
    {!list.length?<p className="hint">עוד אין כללים. הכללים שנלמדים לבד מהתיקונים שלך נמצאים בעמוד "זיכרון".</p>
      :<table className="memtable"><thead><tr><th>הכלל</th><th>מה יקרה</th><th>פעיל</th><th/></tr></thead><tbody>
        {list.map(r=>(<tr key={r.id} style={r.on===false?{opacity:.55}:null}><td className="w"><b>{describeRule(r)}</b></td>
          <td><small>{explainRule(r)}</small></td>
          <td><input type="checkbox" checked={r.on!==false} onChange={e=>upd(r.id,{on:e.target.checked})}/></td>
          <td><button className="btn btn-danger btn-sm" onClick={()=>del(r.id)}>מחיקה</button></td></tr>))}
      </tbody></table>}
  </div>);
}
