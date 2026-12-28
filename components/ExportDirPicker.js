'use client';
/* בחירת תיקיית ייצוא ללקוח: הקבצים יישמרו ישר אליה במקום להורדות.
   עובד בכרום ו-Edge בלבד; בדפדפן אחר הקבצים ממשיכים לרדת להורדות. */
import {useEffect,useState} from 'react';
import {canPickDir,pickExportDir,getExportDir,clearExportDir,ensureDirPermission} from '../lib/exportDir.js';

export default function ExportDirPicker({folderId}){
  const [name,setName]=useState('');const [ok,setOk]=useState(null);const [err,setErr]=useState('');
  const supported=canPickDir();
  useEffect(()=>{
    if(!supported||!folderId)return;
    let dead=false;
    getExportDir(folderId).then(async h=>{
      if(dead)return;setName(h&&h.name||'');
      if(h&&h.queryPermission){const q=await h.queryPermission({mode:'readwrite'}).catch(()=>'prompt');if(!dead)setOk(q==='granted');}
    });
    return()=>{dead=true;};
  },[folderId,supported]);
  if(!folderId)return null;
  if(!supported)return <small className="hint" style={{display:'block'}}>שמירה ישירה לתיקייה עובדת רק ב-Chrome או Edge. בדפדפן הזה הקבצים יורדים להורדות.</small>;
  async function choose(){
    setErr('');
    try{const h=await pickExportDir(folderId);if(h){setName(h.name);setOk(true);}}
    catch(e){setErr('לא הצלחתי לבחור תיקייה: '+e.message);}
  }
  async function allow(){
    const h=await getExportDir(folderId);setOk(await ensureDirPermission(h));
  }
  async function clear(){await clearExportDir(folderId);setName('');setOk(null);}
  return (
    <div className="row" style={{margin:'4px 0',alignItems:'center',gap:6}}>
      <span>📁 תיקיית ייצוא: {name?<b>{name}</b>:<span className="cnt">לא נבחרה (הקבצים יורדים להורדות)</span>}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={choose}>{name?'שינוי תיקייה':'בחירת תיקיית ייצוא'}</button>
      {name&&ok===false&&<button type="button" className="btn btn-primary btn-sm" onClick={allow} title="הדפדפן מבקש אישור מחדש בכל כניסה לאתר">אישור גישה לתיקייה</button>}
      {name&&<button type="button" className="btn btn-ghost btn-sm" onClick={clear}>הסרה</button>}
      {err&&<span className="err">{err}</span>}
    </div>
  );
}
