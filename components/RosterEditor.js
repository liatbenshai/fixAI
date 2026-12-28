'use client';
/* ניהול רשימת המשתתפים של לקוח: שם ותפקיד, קבוע או מזדמן. הדבקה מרובה, קובץ וורד או טקסט, עריכה ומחיקה.
   roster: הרשימה השמורה. onChange(list) שומר. */
import {useState} from 'react';
import {personOf,parseRoster,mergeRoster,keyOf} from '../lib/roster.js';
import {readPeopleFile} from '../lib/peopleFile.js';

export default function RosterEditor({roster,onChange}){
  const list=roster||[];
  const [paste,setPaste]=useState(null);
  const [permNew,setPermNew]=useState(true);
  const [msg,setMsg]=useState('');
  const [newRow,setNewRow]=useState(null);
  function addOne(){const n=mergeRoster(list,parseRoster(newRow,permNew));setNewRow(null);if(n.length!==list.length)onChange(n);}
  const set=(i,patch)=>onChange(list.map((e,j)=>j===i?{...e,...patch}:e));
  const setText=(i,v)=>{
    const p=personOf(v);
    if(!p||!p.name){return;}
    set(i,{name:p.name,full:p.full,...(p.gender?{gender:p.gender}:{})});
  };
  const del=i=>onChange(list.filter((e,j)=>j!==i));
  function addPasted(){
    const add=parseRoster(paste,permNew);
    if(!add.length){setMsg('לא נמצאו שמות בטקסט.');return;}
    const n=mergeRoster(list,add);
    setMsg(`נוספו ${n.length-list.length} משתתפים${add.length>n.length-list.length?` (${add.length-(n.length-list.length)} כבר ברשימה)`:''}.`);
    onChange(n);setPaste(null);
  }
  async function onFile(e){
    const f=e.target.files[0];e.target.value='';if(!f)return;
    try{const t=await readPeopleFile(f);if(!t.trim()){setMsg('לא נמצאו שמות בקובץ.');return;}setMsg('');setPaste(t);}
    catch(x){setMsg('לא הצלחתי לקרוא את הקובץ: '+x.message);}
  }
  return (
    <div className="roster-ed">
      {list.length===0&&<p className="hint" style={{margin:'4px 0'}}>אין עדיין רשימה ללקוח הזה. מדביקים רשימה, מעלים קובץ, או מוסיפים אחד אחד.</p>}
      {list.map((e,i)=>(
        <div key={keyOf(e)+i} className="row" style={{marginTop:4}}>
          <input type="text" className="search" style={{flex:3,minWidth:220}} defaultValue={e.full||e.name} placeholder={'שם ותפקיד, למשל עו"ד יוסי כהן, יו"ר'}
            onBlur={ev=>{if(ev.target.value.trim()!==(e.full||e.name))setText(i,ev.target.value);}}/>
          <select className="search" style={{minWidth:90}} value={e.gender||''} onChange={ev=>set(i,{gender:ev.target.value})} title="מין, לזיהוי דוברים">
            <option value="">מין</option><option value="f">אישה</option><option value="m">גבר</option></select>
          <select className="search" style={{minWidth:90}} value={e.perm?'p':'c'} onChange={ev=>set(i,{perm:ev.target.value==='p'})} title="רק תווית להבחנה בין חברים קבועים למוזמנים. שום דבר לא מסומן לבד">
            <option value="p">קבוע</option><option value="c">מזדמן</option></select>
          <button className="btn btn-ghost btn-sm" onClick={()=>del(i)} title="הסרה מהרשימה">✕</button>
        </div>))}
      <div className="row">
        <button className="btn btn-ghost btn-sm" onClick={()=>setNewRow('')}>+ משתתף</button>
        <button className="btn btn-ghost btn-sm" onClick={()=>setPaste(paste==null?'':null)}>הדבקת רשימה</button>
        <label className="btn btn-ghost btn-sm">העלאת קובץ וורד או טקסט<input type="file" accept=".docx,.txt" hidden onChange={onFile}/></label>
      </div>
      {newRow!=null&&<div className="row"><input type="text" className="search" style={{flex:3,minWidth:220}} autoFocus value={newRow} placeholder={'שם ותפקיד, ואז Enter'}
        onChange={e=>setNewRow(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addOne();}if(e.key==='Escape')setNewRow(null);}}/>
        <select className="search" value={permNew?'p':'c'} onChange={e=>setPermNew(e.target.value==='p')}><option value="p">קבוע</option><option value="c">מזדמן</option></select>
        <button className="btn btn-primary btn-sm" onClick={addOne}>הוספה</button></div>}
      {paste!=null&&<div style={{marginTop:6}}>
        <textarea rows={6} style={{width:'100%'}} value={paste} onChange={e=>setPaste(e.target.value)} autoFocus
          placeholder={'שורה לכל משתתף, למשל:\nמר אלי דוקורסקי- ראש העיר\nעו"ד מימון פאר- חבר מועצה'}/>
        <div className="row">
          <select className="search" value={permNew?'p':'c'} onChange={e=>setPermNew(e.target.value==='p')}>
            <option value="p">כולם קבועים</option><option value="c">כולם מזדמנים</option></select>
          <button className="btn btn-primary btn-sm" onClick={addPasted}>הוספה לרשימה</button></div></div>}
      {msg&&<p className="hint" style={{margin:'4px 0'}}>{msg}</p>}
    </div>
  );
}
