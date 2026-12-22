'use client';
/* שדה של רשימת אנשים (נוכחים, משתתפים, חסרים...): שורה לכל אחד, שם ותפקיד.
   value: הטקסט השמור. placeholderText: מה שיוצא כשלא מילאת (מהתיקייה או מהדף). onCommit(text) שומר. */
import {useEffect,useRef,useState} from 'react';
import {parsePeople,peopleText} from '../lib/people.js';

export default function ListField({value,placeholderText,def,onCommit,from,comma=false}){
  const [rows,setRows]=useState(()=>parsePeople(value,comma));
  const [paste,setPaste]=useState(null);
  // ערך שהשתנה מבחוץ (עבודה אחרת, מחשב אחר) מחליף את השורות. ערך ששמרנו מכאן לא, כדי לא לאבד שורה ריקה חדשה
  const last=useRef(value||'');
  useEffect(()=>{if((value||'')!==last.current){last.current=value||'';setRows(parsePeople(value,comma));}},[value]);
  const save=list=>{const t=peopleText(list,def,comma);if(t!==(value||'')){last.current=t;onCommit(t);}};
  const set=(i,patch)=>setRows(rs=>rs.map((r,j)=>j===i?{...r,...patch}:r));
  const del=i=>{const n=rows.filter((r,j)=>j!==i);setRows(n);save(n);};
  const add=()=>setRows(rs=>[...rs,{name:'',role:''}]);
  const inherited=!rows.length&&placeholderText?parsePeople(placeholderText,comma):[];
  function startFrom(){const n=inherited.map(p=>({...p}));setRows(n);save(n);}
  function addPasted(){const n=[...rows.filter(r=>r.name.trim()),...parsePeople(paste,comma)];setRows(n);save(n);setPaste(null);}
  return (
    <div className="plist">
      {!rows.length&&inherited.length>0&&<div className="plist-inh">
        <span>{from?'מ'+from:'מהדף'}: {inherited.map(p=>p.name).join(', ')}</span>
        <button className="lnk" onClick={startFrom}>לעריכה</button></div>}
      {rows.map((r,i)=>(
        <div key={i} className="plist-row">
          <input value={r.name} placeholder={'שם, למשל עו"ד יוסי כהן'} onChange={e=>set(i,{name:e.target.value})} onBlur={()=>save(rows)}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();save(rows);add();}}}/>
          <input value={r.role} placeholder="תפקיד (לא חובה)" onChange={e=>set(i,{role:e.target.value})} onBlur={()=>save(rows)}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();save(rows);add();}}}/>
          {comma&&<input value={r.alias||''} placeholder={"כינוי, למשל השופט ט'"} onChange={e=>set(i,{alias:e.target.value})} onBlur={()=>save(rows)}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();save(rows);add();}}}/>}
          <button className="plist-x" onClick={()=>del(i)} title="הסרה מהרשימה">✕</button>
        </div>))}
      <div className="plist-btns">
        <button className="lnk" onClick={add}>+ עוד שם</button>
        <button className="lnk" onClick={()=>setPaste(paste==null?'':null)}>הדבקת רשימה</button>
      </div>
      {paste!=null&&<div className="plist-paste">
        <textarea rows={4} autoFocus value={paste} onChange={e=>setPaste(e.target.value)}
          placeholder={'שורה לכל אחד, למשל:\nמר אלי דוקורסקי- ראש העיר\nאו שורה אחת עם פסיקים'}/>
        <button className="btn btn-primary btn-sm" onClick={addPasted}>הוספה לרשימה</button></div>}
    </div>
  );
}
