'use client';
/* שדות מותאמים בדפי ייצוא.
   המערכת קוראת את הדף שהועלה ומוצאת בו:
   1. שדות בסוגריים כפולים, כמו {{סוג ישיבה}} או {{מספר ישיבה}}, בגוף, בכותרת העליונה ובתחתונה.
   2. תוויות ריקות, כמו "מספר תיק:" שאין אחריהן כלום (תווית עם ערך, כמו "טל: 03...", נשארת כמו שהיא).
   את הערכים ממלאים בתיקייה (לכל העבודות שבה) או בעבודה עצמה. ערך של העבודה גובר על התיקייה.
   שדה ששמו כולל "תאריך" מקבל בחירת תאריך. אם בשמו יש גם "עברי", הוא יוצא כתאריך עברי.
   {{מקום|בית הידידות}}: שדה עם ברירת מחדל, שנכנסת כשלא מילאת ערך.
   שדה "X עברי" בלי ערך משלו נלקח מהשדה "X" (למשל {{תאריך הישיבה עברי}} מתוך {{תאריך הישיבה}}). */
import {parseDate,hebDate,gregDate} from './hebdate.js';
import {templateB64} from './templates.js';
import {folderOf} from './folders.js';
import {isListField} from './people.js';

const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
// שדות שהמערכת ממלאת לבד
export const AUTO_FIELDS=['תמליל','כותרת','שם הקובץ','מספר הזמנה','תאריך ההקלטה','אורך ההקלטה','דוברים','שם העבודה','תאריך היום','תאריך','תאריך עברי','תאריך לועזי','שם דובר','שם הדובר','דובר','יום','יום בשבוע','שעה','שעת ההקלטה','סעיף','החלטה','שם מלא'];
const AUTO_LABELS=['שם הקובץ','מספר הזמנה','תאריך ההקלטה','שעה','שעת ההקלטה','אורך ההקלטה','דוברים','סוף ההקלטה'];
const SPK_RE=/^([^\t:]{1,60}):\t/;

function paraTexts(dom){
  return [...dom.getElementsByTagNameNS(W,'p')].map(p=>{
    let s='';
    const walk=n=>{for(const c of n.childNodes){if(c.nodeType!==1)continue;
      if(c.namespaceURI===W&&c.localName==='t')s+=c.textContent;
      else if(c.namespaceURI===W&&(c.localName==='tab'||c.localName==='ptab'||c.localName==='br'))s+='\t';
      else if(!(c.namespaceURI===W&&(c.localName==='pPr'||c.localName==='rPr')))walk(c);}};
    walk(p);return s;
  });
}
export function scanXml(xmls){
  const names=[],seen=new Set();
  let usesDate=false;
  // {{שם|ברירת מחדל}}: מה שאחרי הקו נכנס כשלא מילאת ערך
  const add=(n,kind)=>{
    let def='';const bar=n.indexOf('|');if(bar>=0){def=n.slice(bar+1).trim();n=n.slice(0,bar);}
    n=n.replace(/[\s‎‏]+/g,' ').trim();if(!n||AUTO_FIELDS.includes(n))return;
    if(seen.has(n)){const f=names.find(x=>x.name===n);if(f&&def&&!f.def)f.def=def;return;}
    seen.add(n);names.push(def?{name:n,kind,def}:{name:n,kind});};
  for(const [x,isBody] of xmls){
    const dom=new DOMParser().parseFromString(x,'application/xml');
    const ps=[...dom.getElementsByTagNameNS(W,'p')];
    const texts=paraTexts(dom);
    texts.forEach((t,i)=>{
      for(const m of t.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)){if(/^(תאריך (עברי|לועזי)|יום|יום בשבוע)$/.test(m[1].trim()))usesDate=true;add(m[1],'var');}
      if(isBody&&SPK_RE.test(t))return;   // שורת דובר בתמליל לדוגמה
      // בגוף הדף, תווית ריקה נחשבת שדה רק בטבלה או כשאחריה שורה ריקה ("נוכחים:" ואחריו רשימה אינו שדה)
      if(isBody){let q=ps[i].parentNode,inCell=false;while(q){if(q.localName==='tc'){inCell=true;break;}q=q.parentNode;}
        const next=(texts[i+1]||'').replace(/[\s‎‏]/g,'');
        if(!inCell&&next&&i+1<texts.length)return;}
      for(const seg of t.split('\t')){
        const m=seg.replace(/[‎‏]/g,'').match(/^\s*([א-ת"'״׳][א-ת"'״׳ .\-]{1,28}?)\s*:\s*$/);
        if(m&&!AUTO_LABELS.includes(m[1].trim()))add(m[1],'label');
      }
    });
  }
  // הדף משתמש ב{{תאריך עברי}} או ב{{תאריך לועזי}}: שדה תאריך גלוי, ראשון בטופס, ששניהם מחושבים ממנו
  if(usesDate)names.unshift({name:'תאריך ההקלטה',kind:'date',main:true});
  return names;
}
const cache=new Map();
export async function scanTemplate(b64){
  const {default:JSZip}=await import('jszip');
  const zip=await JSZip.loadAsync(b64,{base64:true});
  const files=Object.keys(zip.files).filter(n=>/^word\/(document|header\d*|footer\d*)\.xml$/.test(n));
  return scanXml(await Promise.all(files.map(async n=>[await zip.file(n).async('string'),n==='word/document.xml'])));
}
// השדות של דף ייצוא לפי המזהה שלו (או הדף הישן מההגדרות)
export async function templateFields(settings,id){
  if(id==='plain')return [];
  const key=id||'legacy';
  if(cache.has(key))return cache.get(key);
  const b64=id?await templateB64(id):(settings.template&&settings.template.b64)||null;
  const f=b64?await scanTemplate(b64):[];
  cache.set(key,f);return f;
}
export function forgetFields(id){cache.delete(id||'legacy');}

export const isDateField=n=>/תאריך/.test(n);
const isHeb=n=>/עברי/.test(n);
export const baseOfHeb=n=>n.replace(/\s*(בעברית|עברי)\s*/,' ').trim();

// שדה של התיק עצמו (תעודת זהות של הנקבל): שונה בכל דיון, לא עובר מהתיקייה
const isCaseField=n=>/תעודת זהות|ת\.?\s?ז|ת"ז|ת״ז/.test(n);
// מה שעובר מהתיקייה לעבודה: רק ערכים קבועים של הלקוח. רשימות אנשים (נוכחים, עדים, מותב...) הן של הדיון הקודם ולא עוברות לבד
export function inheritedVars(folder,fields){
  const defOf=Object.fromEntries((fields||[]).map(f=>[f.name,f.def]));
  return Object.fromEntries(Object.entries((folder&&folder.vars)||{}).filter(([k])=>!isListField(k,defOf[k])&&!isCaseField(k)));
}
// הערכים של העבודה: מהתיקייה ומהעבודה
export function varsFor(settings,work){
  const f=folderOf(settings,work);
  const out={...inheritedVars(f)};
  Object.entries((work&&work.meta&&work.meta.vars)||{}).forEach(([k,v])=>{if(v!=null&&String(v).trim()!=='')out[k]=v;});
  return out;
}
// הערך שייכנס לקובץ: תאריכים מומרים, עברי מחושב
export function outValue(name,vars){
  let v=vars[name];
  if((v==null||v==='')&&isHeb(name)&&isDateField(name)){const b=baseOfHeb(name);if(b!==name)v=vars[b];}
  if(v==null)return '';
  if(isDateField(name)){const d=parseDate(v);if(d)return isHeb(name)?hebDate(d):gregDate(d);}
  return String(v);
}
// כל הערכים לייצוא. fDate הוא תאריך ההקלטה (אם אין, היום)
// names: השדות שנמצאו בדף. שדה שלא מולא יוצא ריק (ולא {{...}})
export function exportValues(vars,fDate,names=[]){
  const d=parseDate(vars&&vars['תאריך ההקלטה'])||parseDate(fDate)||new Date();
  const day=new Intl.DateTimeFormat('he',{weekday:'long'}).format(d).replace(/^יום\s*/,'');
  const out={'תאריך עברי':hebDate(d),'תאריך לועזי':gregDate(d),'יום':day,'יום בשבוע':day};
  [...new Set([...Object.keys(vars||{}),...names])].forEach(k=>{out[k]=outValue(k,vars||{});});
  return out;
}
