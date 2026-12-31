// סדר יום של ישיבה: קריאה מטקסט או מקובץ וורד, והמרת "סעיף 3:" לפריט השלישי ברשימה.
import {headingAlone} from './doc.js';

const clean=s=>String(s||'').replace(/\u00a0/g,' ').replace(/^\s*(?:סעיף\s*)?\d+(?:\.\d+)*\s*[.):\-–]\s*/,'').replace(/^[•·\-–*]\s+/,'').replace(/\s+/g,' ').trim();
// טקסט חופשי (שורה לפריט) -> רשימת פריטים בלי מספור
export function parseAgendaText(text){
  return String(text||'').split(/\r?\n/).map(clean).filter(Boolean);
}
// קובץ וורד -> פריטים: כל פסקה בגוף המסמך (וגם תאי טבלה) היא פריט
export async function agendaFromDocx(file){
  const JSZip=(await import('jszip')).default;
  const zip=await JSZip.loadAsync(await file.arrayBuffer());
  const f=zip.file('word/document.xml');if(!f)throw new Error('לא נמצא טקסט בקובץ הוורד');
  const xml=await f.async('string');
  const dec=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
  const out=[];
  for(const m of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)){
    const t=[...m[0].matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g)].map(x=>x[1]!=null?dec(x[1]):' ').join('');
    const c=clean(t);if(c)out.push(c);
  }
  return out;
}
export async function agendaFromFile(file){
  if(/\.docx$/i.test(file.name))return agendaFromDocx(file);
  return parseAgendaText(await file.text());
}
// "סעיף 3:" / "סעיף מספר 3:" לבד בשורה -> {lvl:1,n:3,title:<הפריט השלישי>}; אחרת null
export function agendaHeading(bodyText,agenda){
  if(!agenda||!agenda.length)return null;
  const al=headingAlone(bodyText);
  if(!al||al.lvl!==1||!al.n)return null;
  const t=agenda[al.n-1];
  return t?{lvl:1,n:al.n,title:t}:null;
}
