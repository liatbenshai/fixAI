'use client';
// בדיקת דיוק לא הרסנית על עבודה קיימת (גם גמורה): מריצים את הזיהוי החכם על עותק בזיכרון של הטקסט הגולמי השמור בעבודה,
// ומשווים מול הנוסח הסופי. העבודה עצמה לא משתנה ושום דבר לא נשמר (חוץ מהקריאה ל-Claude).
import {speakerLines,runSmartLines} from './smartSpeakers.js';
import {buildSnap} from './spSnap.js';
import {measureSnaps} from './speakerAccuracy.js';
import {readParas} from './doc.js';
import {defaultPeople,tnameOf} from '../components/work/SmartRedo.js';
import {folderOf,folderLabel} from './folders.js';
import {kindOf} from './names.js';
import {habitsForPrompt} from './speakerLearn.js';
import {fixesForPrompt} from './speakerFixes.js';

const GENERIC=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
// מה בעבודה זמין לבדיקה, ומה חסר
export function dryRunInfo(work){
  const lines=work.raw?speakerLines(work.raw):[];
  const generic=lines.length?lines.filter(l=>GENERIC.test(l.speaker)).length/lines.length:0;
  const people=((work.meta&&work.meta.client)||[]).filter(c=>c.name&&c.name.trim());
  const missing=[];
  if(!work.html)missing.push('אין נוסח סופי בעבודה');
  if(!lines.length)missing.push('הטקסט הגולמי של התוכנה לא נשמר בעבודה');
  else if(generic<0.5&&!people.length)missing.push('הגולמי כבר עם שמות, ואין רשימת משתתפים להשוואה');
  else if(generic>=0.5&&people.length<2)missing.push('אין ברשימת המשתתפים של העבודה לפחות שני שמות');
  return {lines:lines.length,generic,people:people.length,mode:generic>=0.5?'rerun':'named',missing};
}
export async function dryRunWork(work,settings,onStep,sheetIn){
  const info=dryRunInfo(work);
  if(info.missing.length)throw new Error('חסר: '+info.missing.join('; '));
  const d=document.createElement('div');d.innerHTML=work.html;
  const paras=readParas(d);
  const lines=speakerLines(work.raw);
  let cost=0,items,unknown=0,total=lines.length,hasSheet=false,anchors=0,sheetInfo=null;
  if(info.mode==='named'){
    // הגולמי כבר אחרי זיהוי חכם: משווים אותו ישירות לסופי, בלי קריאה ל-Claude
    items=lines.map(l=>({name:String(l.speaker).trim(),text:l.content}));
  }else{
    const fo=folderOf(settings,work),meeting=kindOf(settings,work)==='meeting',useRole=!!(fo&&fo.roleLabels);
    const named=defaultPeople(work,fo,[],meeting).filter(p=>p.name.trim());
    const ctx={type:(work.meta&&work.meta.ctx&&work.meta.ctx.type)||(fo&&fo.ctxType)||'',notes:(work.meta&&work.meta.ctx&&work.meta.ctx.notes)||''};
    const names=named.map(p=>p.name.trim());
    const r=await runSmartLines({lines,client:named,ctx,sheet:sheetIn||(work.meta&&work.meta.recSheet)||null,habits:fo&&fo.habits?habitsForPrompt(fo.habits,names):[],fixes:fixesForPrompt(settings.spFixes,names),folder:folderLabel(fo),onStep});
    cost=r.cost||0;unknown=r.assign.filter(a=>a.p<0).length;
    items=r.assign.map(a=>({name:a.p>=0?tnameOf(named[a.p]||r.people[a.p],useRole,meeting):a.from,text:a.text,cat:a.p<0?0:a.byLabel?3:(a.sure?1:2),why:a.why,from:a.from,t:a.t}));
    hasSheet=!!(sheetIn||(work.meta&&work.meta.recSheet));anchors=r.anchors||0;sheetInfo=r.sheetInfo||null;
  }
  const snap=buildSnap(items,{keepWhy:true});
  const m=measureSnaps([{name:work.name,snap,paras}]);
  saveDry(work.id,{snap,name:work.name,at:new Date().toISOString(),hasSheet,anchors,sheetInfo,cost,mode:info.mode});
  return {...m,unknown,all:total,cost,mode:info.mode,hasSheet,anchors,sheetInfo};
}

// התוצאה המלאה נשמרת בדפדפן, כדי לאבחן שוב בלי לשלם על קריאות ל-Claude
const KEY=id=>'spdry:'+id;
// דף המקליט שצורף לבדיקה נשמר בדפדפן (בלי קבצי התמונות), כדי שהאבחון החינמי לא ידרוש לצרף אותו שוב
export function saveSheet(id,sh){try{if(!sh||!sh.rows){localStorage.removeItem('spsheet:'+id);return;}const {rows,start,timeKind,seats,people}=sh;localStorage.setItem('spsheet:'+id,JSON.stringify({rows,start,timeKind,seats,people}));}catch(e){}}
export function loadSheet(id){try{return JSON.parse(localStorage.getItem('spsheet:'+id)||'null');}catch(e){return null;}}
function saveDry(id,o){try{localStorage.setItem(KEY(id),JSON.stringify(o));}catch(e){}}
export function loadDry(id){try{return JSON.parse(localStorage.getItem(KEY(id))||'null');}catch(e){return null;}}
export function parasOfWork(work){const d=document.createElement('div');d.innerHTML=work.html||'';return readParas(d);}
