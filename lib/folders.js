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

// לקוח קבוע = תיקייה עם תבנית (דף ייצוא) ייחודית משלה
export const isRegular=f=>!!(f&&f.template);
// שם הלקוח מתוך שם התבנית: "עיריית קריית ביאליק - דף ייצוא" -> "עיריית קריית ביאליק"
export const clientNameOfTemplate=n=>String(n||'').replace(/\s*[-–—:]?\s*דף\s+ייצוא\s*$/,'').replace(/\s*[-–—]\s*$/,'').trim();
// תבנית חדשה -> תיקיית לקוח (בלי כפילות: אם כבר יש תיקייה לתבנית או תיקייה בשם הזה בלי תבנית, משתמשים בה)
export function folderForNewTemplate(folders,t){
  if(folders.some(f=>f.template===t.id))return null;
  const name=clientNameOfTemplate(t.name)||t.name;
  const same=folders.find(f=>f.name.trim()===name&&!f.template);
  if(same)return {folders:folders.map(f=>f===same?{...f,template:t.id}:f)};
  return {folders:[...folders,{id:newFolderId(),name,order:'',template:t.id}]};
}
// עבודה חדשה חייבת לקוח ומספר עבודה
export const missingClientJob=(folder,jobNo)=>!folder?'בחרי לקוח (תיקייה) לעבודה.':!String(jobNo||'').trim()?'כתבי מספר עבודה. אין עבודה בלי לקוח ובלי מספר.':'';

// השם של הלקוח יחד עם ההערה הקבועה שלו (למשל "בית משפט לענייני משפחה"). נשלח ל-Claude בשיוך דוברים, ובבדיקת הכתיב היא כבר נכנסת מ-folder.note
export const folderLabel=f=>f?(f.name||'')+(f.note&&String(f.note).trim()?' - '+String(f.note).trim().slice(0,400):''):'';
