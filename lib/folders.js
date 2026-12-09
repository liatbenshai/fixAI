'use client';
import {isListField} from './people.js';
/* תיקיות: כמה קבצים של אותה עבודה (אותו לקוח) יחד.
   נשמרות בהגדרות (settings.folders), וכל עבודה מצביעה על התיקייה שלה ב-meta.folder.
   מספר ההזמנה והדוברים של הלקוח מוגדרים פעם אחת בתיקייה וחלים על כל הקבצים בה. */
export const foldersOf=settings=>settings.folders||[];
export const folderOf=(settings,work)=>{const id=work&&work.meta&&work.meta.folder;return id?foldersOf(settings).find(f=>f.id===id)||null:null;};
export const newFolderId=()=>'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
// מספר ההזמנה של עבודה: מהתיקייה אם יש, אחרת מהעבודה עצמה
export const orderOf=(settings,work,own)=>{const f=folderOf(settings,work);return (f&&f.order)||own||'';};
export const baseName=n=>(n||'').replace(/\.[^.]+$/,'');

// רשימות האנשים (נוכחים, משתתפים...) שמילאת בעבודה נשמרות גם בתיקייה, כדי שהעבודה הבאה של הלקוח תתחיל מהן.
// מחזיר את השינוי להגדרות, או null כשאין מה לשמור
export function rememberLists(settings,folderId,vars,fields){
  if(!folderId||!vars)return null;
  const folders=foldersOf(settings);const fo=folders.find(f=>f.id===folderId);if(!fo)return null;
  const names=(fields||[]).filter(f=>isListField(f.name,f.def)).map(f=>f.name);
  const add={};names.forEach(n=>{if(vars[n]!=null&&String(vars[n]).trim()&&(fo.vars||{})[n]!==vars[n])add[n]=vars[n];});
  if(!Object.keys(add).length)return null;
  return {folders:folders.map(f=>f.id===folderId?{...f,vars:{...(f.vars||{}),...add}}:f)};
}
