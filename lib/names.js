/* שמות בישיבות: ברשימת המשתתפים שם מלא ותפקיד, ובתמליל תואר, אות ראשונה ושם משפחה.
   "עו"ד יוסי כהן, יו"ר הוועדה" -> בתמליל: עו"ד י. כהן */
import {folderOf} from './folders.js';

const TITLES=['מר','גב\'','גב׳','גברת','עו"ד','עו״ד','ד"ר','ד״ר','פרופ\'','פרופ׳','פרופסור','רו"ח','רו״ח','אדר\'','אדר׳','אינג\'','אינג׳','מהנדס','מהנדסת',
  'הרב','הרבנית','כב\'','כב׳','השופט','השופטת','ח"כ','ח״כ','השר','השרה','סגן','סגנית','רס"ן','רס״ן','סא"ל','סא״ל','אל"ם','אל״ם','תא"ל','תא״ל','ניצב','רפ"ק','רפ״ק','עו"ס','עו״ס'];
// מפרק: תואר, שם פרטי, שם משפחה, תפקיד
export function parseFull(full){
  let s=String(full||'').trim();if(!s)return null;
  let role='';
  const m=s.match(/^(.*?)(?:\s*,\s*|\s+[-–—]\s+)(.+)$/);
  if(m){s=m[1].trim();role=m[2].trim();}
  const tk=s.split(/\s+/).filter(Boolean);
  const title=[];while(tk.length>1&&TITLES.includes(tk[0]))title.push(tk.shift());
  const first=tk.length>1?tk.shift():'';
  return {title:title.join(' '),first,last:tk.join(' '),role};
}
export function shortOf(full){
  const f=parseFull(full);if(!f)return '';
  return [f.title,f.first?f.first[0]+'.':'',f.last].filter(Boolean).join(' ');
}
export function kindOf(settings,work){
  const k=work&&work.meta&&work.meta.kind;if(k)return k;
  const f=folderOf(settings,work);return (f&&f.kind)||'conv';
}
// שם בתמליל -> שם מלא ותפקיד, לרשימת המשתתפים (רק בישיבה)
export function fullNamesFor(settings,work,speakers){
  if(kindOf(settings,work)!=='meeting')return null;
  const out={};(speakers||[]).forEach(s=>{if(s.full&&s.full.trim())out[s.name]=s.full.trim();});
  return out;
}

/* האם האדם כבר מופיע ברשימה אחרת בדף (בעלי תפקידים, מוזמנים, יו"ר, חסרים...).
   כך ברשימת הנוכחים שנבנית מהדוברים לא יופיע פעמיים מי שכבר רשום בשדה אחר.
   משווים שם משפחה, ושם פרטי או האות הראשונה שלו */
const escR=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const nq=s=>String(s||'').replace(/[״]/g,'"').replace(/[׳]/g,"'").replace(/[\u200e\u200f]/g,'');
export function listedIn(person,text){
  const f=parseFull(nq(person));if(!f||!f.last||!f.first)return false;
  const word=w=>new RegExp('(^|[^א-ת])'+escR(w)+'(?=$|[^א-ת])');
  const L=word(f.last);
  const F=/\.$/.test(f.first)?new RegExp('(^|[^א-ת])'+escR(f.first[0])):word(f.first);
  return nq(text).split(/\n|,|;/).some(l=>L.test(l)&&F.test(l));
}
