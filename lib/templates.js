'use client';
/* דפי הייצוא שהועלו (דף לוגו, בית משפט...). שמורים בטבלה templates, כל אחד עם שם.
   איזה דף משמש בייצוא: מה שנבחר בעבודה, אחרת של התיקייה, אחרת ברירת המחדל מההגדרות. */
import {sb} from './db.js';
import {folderOf} from './folders.js';

const chk=({data,error})=>{if(error)throw new Error(missing(error.message)?MISSING:error.message);return data;};
const missing=m=>/templates/.test(m||'')&&/(does not exist|schema cache|relation)/i.test(m||'');
export const MISSING='טבלת דפי הייצוא עוד לא קיימת במסד. צריך להריץ ב-Supabase את פקודת ה-SQL החדשה (בסוף הקובץ supabase/schema.sql).';

export async function listTemplates(){return chk(await sb().from('templates').select('id,name,file_name,created_at').order('created_at'));}
const cache=new Map();
export async function templateB64(id){
  if(cache.has(id))return cache.get(id);
  const r=chk(await sb().from('templates').select('b64').eq('id',id).single());
  cache.set(id,r.b64);return r.b64;
}
export async function addTemplate(name,fileName,b64){
  const {data:{user}}=await sb().auth.getUser();
  return chk(await sb().from('templates').insert({user_id:user.id,name,file_name:fileName,b64}).select('id,name,file_name,created_at').single());
}
export async function renameTemplate(id,name){chk(await sb().from('templates').update({name}).eq('id',id));}
export async function replaceTemplateFile(id,fileName,b64){cache.delete(id);chk(await sb().from('templates').update({file_name:fileName,b64}).eq('id',id));}
export async function deleteTemplate(id){cache.delete(id);chk(await sb().from('templates').delete().eq('id',id));}

// המזהה של הדף לעבודה הזו. 'plain' = בלי דף, העיצוב הפשוט של המערכת
export function templateIdFor(settings,work){
  const own=work&&work.meta&&work.meta.template;if(own)return own;
  const f=folderOf(settings,work);if(f&&f.template)return f.template;
  return settings.defaultTemplate||null;
}
export function readDocxFile(file){
  return new Promise((res,rej)=>{
    if(!/\.(docx|dotx)$/i.test(file.name))return rej(new Error('צריך קובץ Word מסוג docx או dotx. קובץ doc ישן צריך לשמור מחדש כ-docx.'));
    if(file.size>3*1048576)return rej(new Error('הקובץ גדול מ-3MB. כדאי לשמור אותו מחדש עם תמונה קטנה יותר.'));
    const rd=new FileReader();rd.onload=()=>res(rd.result.split(',')[1]);rd.onerror=()=>rej(rd.error);rd.readAsDataURL(file);
  });
}
