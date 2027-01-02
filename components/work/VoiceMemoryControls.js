'use client';
import {useState} from 'react';
import {clock} from '../../lib/range.js';

export function VoiceMemorySettings({vid,useMemory,setUseMemory,onForget}){
  const [confirm,setConfirm]=useState(null);
  if(!vid.memoryScope)return <p className="hint">אין תיקיית לקוח מזוהה. זיכרון בין עבודות אינו זמין.</p>;
  const m=vid.memory;
  function offer(key,label,request){
    return confirm===key?<span><button type="button" className="btn btn-sm btn-ghost" disabled={vid.memoryLoading} onClick={()=>{setConfirm(null);setUseMemory(false);onForget(request);}}>אישור מחיקה</button>
      <button type="button" className="btn btn-sm btn-ghost" onClick={()=>setConfirm(null)}>ביטול</button></span>:
      <button type="button" className="btn btn-sm btn-ghost" disabled={vid.memoryLoading} onClick={()=>setConfirm(key)}>{label}</button>;
  }
  return <div style={{borderTop:'1px solid var(--border,#ddd)',paddingTop:8}}>
    <b>זיכרון קולי מקומי · {vid.memoryClient}</b>
    <p className="hint">נשמר בדפדפן הזה בלבד, לדוברים מזוהים של הלקוח הזה. טביעות קול הן מידע רגיש; אין שמירה או שימוש ללא בחירתך, ואין סנכרון בין מחשבים.</p>
    {vid.memoryLoading?<p className="hint">טוענת את הזיכרון…</p>:vid.memoryError?<p className="hint">{vid.memoryError}</p>:<>
      <label><input type="checkbox" checked={useMemory} disabled={!m?.usable} onChange={e=>setUseMemory(e.target.checked)}/> להשוות גם לדגימות שנשמרו בעבר ({m?.usable||0} תואמות לרשימת המשתתפים)</label>
      {!!m?.count&&<details style={{margin:'5px 0'}}><summary>{m.people.length} דוברים · {m.count} דגימות שמורות · ניהול ומחיקה</summary>
        {m.people.map(p=><details key={p.id}><summary>{p.name} ({p.count})</summary>
          {offer('person:'+p.id,'לשכוח את הדובר',{identity:p.id})}
          {p.sources.map(s=><div className="row" key={s.id}><span>{s.workTitle||'עבודת המקור'} · {clock(s.a)}</span>{offer('sample:'+s.id,'מחיקת דגימה',{sample:s.id})}</div>)}
        </details>)}
        {offer('all','מחיקת כל הזיכרון של לקוח זה',{all:true})}
      </details>}
    </>}
  </div>;
}

export function VoiceMemoryEnrollment({vid,playing,listen,onRemember}){
  const [selected,setSelected]=useState(new Set());
  if(!vid.memoryScope)return null;
  const enroll=vid.enroll||[];
  return <details style={{margin:'8px 0'}}>
    <summary>למידה מהאימותים שלך · {enroll.length} דגימות כשירות לשמירה</summary>
    <p className="hint">אפשר לזכור דגימות מאומתות של אנשים ששמם המלא ידוע, ורק באישור שלך. יישמרו טביעת קול והפניה למקטע, לא קובץ השמע. זיכרון אינו אימות אוטומטי.</p>
    {!enroll.length&&<p className="hint">אין דגימות כשירות בטווח: נדרשים אימות מפורש, שמע מתאים ושם אישי מלא חד-משמעי.</p>}
    <div className="fsr-list">{enroll.map(s=><div className="fsr-row" key={s.id}>
      <label><input type="checkbox" disabled={vid.memorySaving} checked={selected.has(s.id)} onChange={e=>{const checked=e.target.checked;setSelected(x=>{const n=new Set(x);checked?n.add(s.id):n.delete(s.id);return n;});}}/> {s.person} · {clock(s.a)}</label>
      <button type="button" className="btn btn-ghost btn-sm" onClick={()=>listen('enroll'+s.id,s.a,s.b)}>{playing==='enroll'+s.id?'⏹':'▶'} דגימה מאומתת</button>
    </div>)}</div>
    <button type="button" className="btn btn-primary btn-sm" disabled={!selected.size||vid.memorySaving} onClick={()=>{onRemember([...selected]);setSelected(new Set());}}>{vid.memorySaving?'שומרת…':'לשמור '+selected.size+' דגימות עבור '+vid.memoryClient}</button>
  </details>;
}
