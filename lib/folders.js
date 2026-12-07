'use client';
/* תיקיות: כמה קבצים של אותה עבודה (אותו לקוח) יחד.
   נשמרות בהגדרות (settings.folders), וכל עבודה מצביעה על התיקייה שלה ב-meta.folder.
   מספר ההזמנה והדוברים של הלקוח מוגדרים פעם אחת בתיקייה וחלים על כל הקבצים בה. */
export const foldersOf=settings=>settings.folders||[];
export const folderOf=(settings,work)=>{const id=work&&work.meta&&work.meta.folder;return id?foldersOf(settings).find(f=>f.id===id)||null:null;};
export const newFolderId=()=>'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
// מספר ההזמנה של עבודה: מהתיקייה אם יש, אחרת מהעבודה עצמה
export const orderOf=(settings,work,own)=>{const f=folderOf(settings,work);return (f&&f.order)||own||'';};
export const baseName=n=>(n||'').replace(/\.[^.]+$/,'');
