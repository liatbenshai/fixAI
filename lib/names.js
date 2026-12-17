/* שמות בישיבות: ברשימת המשתתפים שם מלא ותפקיד, ובתמליל תואר, אות ראשונה ושם משפחה.
   "עו"ד יוסי כהן, יו"ר הוועדה" -> בתמליל: עו"ד י. כהן */
import {folderOf} from './folders.js';
import {parsePeople} from './people.js';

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
// שם בתמליל -> השם ברשימת הדוברים: בישיבה שם מלא ותפקיד, ובשיחה רגילה מה שנכתב ב"בראש התמליל"
export function fullNamesFor(settings,work,speakers){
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

/* כל המשתתפים שהוקלדו לעבודה: הדוברים של הלקוח (שלב 2 בעבודה חדשה, ובתיקייה)
   ורשימות כמו נוכחים, משתתפים, מוזמנים ובעלי תפקידים. לא חסרים ונעדרים, כי הם לא היו שם.
   מחזיר את מי שעוד לא ברשימת הדוברים, כדי שיופיעו בצד גם אם המערכת לא זיהתה שדיברו */
const PRESENT_RE=/נוכחים|משתתפים|מוזמנים|בעלי תפקידים|מותב|דירקטורים|חברי|יו"ר|יו״ר/;
const ABSENT_RE=/חסרים|נעדרים|לא נכחו/;
const genderOfTitle=t=>/^(גב['׳]|גברת|הגב['׳]|הרבנית|השופטת|השרה|סגנית|מהנדסת)/.test(t||'')?'f':/^(מר|הרב|השופט|השר|סגן|מהנדס)$/.test((t||'').split(' ')[0])?'m':'';
export function missingAttendees(settings,work,speakers){
  const meeting=kindOf(settings,work)==='meeting';
  const fo=folderOf(settings,work)||{};const m=work.meta||{};
  const people=[];
  [...(m.client||[]),...(fo.client||[])].forEach(c=>{
    const full=(c.full||'').trim();const name=(meeting&&full?shortOf(full):'')||(c.name||'').trim();
    if(name)people.push({name,gender:c.gender||'',...(full?{full}:{})});
  });
  const vars={...(fo.vars||{}),...(m.vars||{})};
  Object.entries(vars).forEach(([k,v])=>{
    if(!PRESENT_RE.test(k)||ABSENT_RE.test(k)||!v)return;
    parsePeople(String(v).replace(/\s*\/\/\s*/g,'\n')).forEach(p=>{
      const full=p.role?p.name+', '+p.role:p.name;
      const name=(meeting?shortOf(full):'')||p.name;
      const f=parseFull(full);
      people.push({name,gender:genderOfTitle(f&&f.title),...(meeting||p.role?{full}:{})});
    });
  });
  const key=s=>nq(s).replace(/\s+/g,' ').trim();
  const have=new Set();(speakers||[]).forEach(s=>{have.add(key(s.name));if(s.full){have.add(key(s.full));have.add(key(shortOf(s.full)));}});
  const out=[];
  // מי שנמחק מרשימת הדוברים של העבודה הזו לא חוזר מהתיקייה או מרשימת המשתתפים
  const gone=new Set(((m.dropped)||[]).map(key));
  people.forEach(p=>{
    if(gone.has(key(p.name))||(p.full&&gone.has(key(p.full))))return;
    const ks=[key(p.name),p.full&&key(p.full),p.full&&key(shortOf(p.full))].filter(Boolean);
    if(ks.some(k=>have.has(k)))return;
    // אותו אדם בשם מלא ובקיצור, או רשום כבר בתמליל בשם המשפחה והאות הראשונה
    if((speakers||[]).some(s=>listedIn(p.full||p.name,s.full||s.name)||listedIn(s.full||s.name,p.full||p.name)))return;
    ks.forEach(k=>have.add(k));out.push(p);
  });
  return out;
}
