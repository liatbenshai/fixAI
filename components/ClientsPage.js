'use client';
/* ניהול לקוחות קבועים: כל התיקיות (לקוח = תיקייה) במקום אחד, גם כשאין בהן עבודה פעילה.
   לכל לקוח: שם, מספר הזמנה, דף ייצוא (תבנית), סוג תמלול, סוגי ישיבות, רשימת משתתפים עם תפקידים. */
import {useEffect,useState} from 'react';
import {foldersOf,newFolderId} from '../lib/folders.js';
import {listTemplates} from '../lib/templates.js';
import {typesOf} from '../lib/meetingTypes.js';
import ExportDirPicker from './ExportDirPicker.js';
import {FolderForm,folderSummary} from './NewWork.js';

export default function ClientsPage({settings,setSettings}){
  const folders=foldersOf(settings);
  const [edit,setEdit]=useState(null);   // 'new' או id
  const [tpls,setTpls]=useState([]);
  useEffect(()=>{listTemplates().then(setTpls).catch(()=>{});},[]);
  const save=(id,v)=>{
    if(id==='new')setSettings({folders:[...folders,{id:newFolderId(),...v}]});
    else setSettings({folders:folders.map(f=>f.id===id?{...f,...v}:f)});
    setEdit(null);
  };
  const del=f=>{
    if(!confirm(`למחוק את הלקוח "${f.name}"? העבודות שלו לא יימחקו, הן יעברו ל"בלי תיקייה".`))return;
    setSettings({folders:folders.filter(x=>x.id!==f.id)});
  };
  return (
    <div className="wrap one">
      <div className="card">
        <h2>לקוחות קבועים</h2>
        <p className="hint" style={{marginTop:0}}>כל לקוח הוא תיקייה, והיא נשמרת כאן גם כשאין בה עבודה פתוחה. בכל לקוח מגדירים פעם אחת: דף הייצוא שלו (התבנית), סוג התמלול, סוגי הישיבות (דירקטוריון, ועדות...) ורשימת המשתתפים עם התפקידים. בעבודה חדשה בוחרים את הלקוח, מסמנים מי נוכח, ובוחרים את סוג הישיבה.</p>
        <div className="row" style={{marginTop:0}}><button className="btn btn-primary" onClick={()=>setEdit('new')}>+ לקוח חדש</button></div>
        {edit==='new'&&<FolderForm settings={settings} onSave={v=>save('new',v)} onCancel={()=>setEdit(null)}/>}
        {!folders.length&&edit!=='new'&&<p className="empty">עוד אין לקוחות. אפשר להוסיף לקוח חדש.</p>}
        {folders.map(f=>(
          <div key={f.id} className="card" style={{marginTop:10,background:'#fafcff'}}>
            <div className="row" style={{margin:0,justifyContent:'space-between'}}>
              <b>📂 {f.name}{f.order?' · הזמנה '+f.order:''}</b>
              <span>
                {edit!==f.id&&<button className="btn btn-ghost btn-sm" onClick={()=>setEdit(f.id)}>עריכה</button>}
                <button className="btn btn-danger btn-sm" style={{marginInlineStart:6}} onClick={()=>del(f)}>מחיקה</button>
              </span>
            </div>
            <p className="hint" style={{margin:'4px 0'}}>{folderSummary(f,tpls,settings)} · {(f.roster||[]).length} משתתפים ברשימה{typesOf(f).length?' · סוגי ישיבות: '+typesOf(f).join(', '):''}{f.note?' · הקשר: '+f.note:''}</p>
            <ExportDirPicker folderId={f.id}/>
            {edit===f.id&&<FolderForm settings={settings} init={f} onSave={v=>save(f.id,v)} onCancel={()=>setEdit(null)}/>}
          </div>))}
      </div>
    </div>
  );
}
