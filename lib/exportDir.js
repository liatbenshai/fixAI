'use client';
// תיקיית ייצוא לכל לקוח: הדפדפן שומר "ידית" לתיקייה (IndexedDB), והקובץ נשמר ישר אליה.
// עובד רק בכרום ו-Edge. בכל כניסה חדשה לאתר הדפדפן מבקש אישור מחדש בלחיצה אחת.
import {saveHandle,loadHandle} from './audio.js';

const key=id=>'exportdir:'+id;
export const canPickDir=()=>typeof window!=='undefined'&&'showDirectoryPicker' in window;

export async function pickExportDir(folderId){
  try{
    const h=await window.showDirectoryPicker({mode:'readwrite',id:'fixai-'+folderId.slice(0,24)});
    await saveHandle(key(folderId),h);return h;
  }catch(e){if(e&&e.name==='AbortError')return null;throw e;}
}
export const getExportDir=folderId=>folderId?loadHandle(key(folderId)).catch(()=>null):Promise.resolve(null);
export async function clearExportDir(folderId){await saveHandle(key(folderId),undefined);}
export async function exportDirName(folderId){const h=await getExportDir(folderId);return h&&h.name||'';}

// מבקש הרשאה אם צריך. חייב לרוץ בתוך לחיצה של המשתמשת. מחזיר true כשאפשר לכתוב
export async function ensureDirPermission(h){
  if(!h||!h.queryPermission)return false;
  try{
    if(await h.queryPermission({mode:'readwrite'})==='granted')return true;
    return (await h.requestPermission({mode:'readwrite'}))==='granted';
  }catch(e){return false;}
}

// מתחיל מיד בלחיצה (לפני בניית הקובץ), כדי שהבקשה תיחשב ללחיצה. מחזיר הבטחה ל-{dir: ידית מורשית או null, had: האם נבחרה תיקייה}
export function prepareExportDir(folderId){
  const none={dir:null,had:false};
  if(!folderId||!canPickDir())return Promise.resolve(none);
  return getExportDir(folderId).then(async h=>h?{dir:await ensureDirPermission(h)?h:null,had:true}:none).catch(()=>none);
}

// כותב את הקובץ לתיקייה. מחזיר את שם התיקייה, או null כשלא הצליח (ואז מורידים כרגיל)
export async function writeToDir(dir,blob,name){
  if(!dir)return null;
  try{
    const fh=await dir.getFileHandle(name.replace(/[\\/:*?"<>|]/g,'-'),{create:true});
    const w=await fh.createWritable();await w.write(blob);await w.close();
    return dir.name;
  }catch(e){return null;}
}
