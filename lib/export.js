'use client';
/* ייצוא ל-Word, משותף למסך העבודה ולמסך הסקירה */
import {buildDocx} from './docx.js';
import {buildDocxFromTemplate,defText} from './template.js';
import {listedIn} from './names.js';
import {templateB64} from './templates.js';
import {triggerDL} from './files.js';
import {prepareExportDir,writeToDir} from './exportDir.js';
import {templateFields,exportValues} from './fields.js';
import {parseDate,gregDate} from './hebdate.js';
import {addMeetingGaps} from './gaps.js';
import {headingOf,headingAlone,subNumber} from './doc.js';

// paras: [{speaker,text}]. info: {fName,fDate,fLen,order,workName,vars}. vars: ערכי השדות המותאמים. templateId: מזהה דף, 'plain' או null
// דובר בלי טקסט ואחריו פסקת המשך: זו אותה פסקה (קורה כשיורדים שורה מיד אחרי שם הדובר), ולכן מאחדים
export function tidyParas(paras){
  const out=[];let h1n=0;
  for(let i=0;i<paras.length;i++){
    let p=paras[i];
    // סעיף או החלטה שנכתבו בלי Enter בסוף, או "סעיף 1:" בשורה אחת והשם בשורה הבאה: יוצאים ככותרת
    if(p.h===1)h1n++;
    if(!p.h&&!p.tag){
      const t=String(p.text||'').trim();
      const al=headingAlone(t),nx=paras[i+1];
      if(al&&nx&&!nx.h&&!nx.tag&&String(nx.text||'').trim()){
        const title=String(nx.text).trim();i++;
        if(al.lvl===1){h1n++;out.push({...p,speaker:null,h:1,text:(al.n??h1n)+'. '+title});}
        else if(al.lvl===3)out.push({...p,speaker:null,h:3,text:(al.n??subNumber(out.filter(x=>x.h)))+' '+title});
        else out.push({...p,speaker:null,h:2,text:t+' '+title});
        continue;
      }
      const h=headingOf(t);
      if(h){
        if(h.lvl===1){h1n++;out.push({...p,speaker:null,h:1,text:(h.n??h1n)+'. '+h.title});}
        else if(h.lvl===3)out.push({...p,speaker:null,h:3,text:(h.n??subNumber(out.filter(x=>x.h)))+' '+h.title});
        else out.push({...p,speaker:null,h:2,text:h.title});
        continue;
      }
    }
    if(p.speaker&&!String(p.text||'').trim()){
      const nx=paras[i+1];
      if(nx&&(!nx.speaker||nx.cont)&&!nx.tag&&!nx.h&&String(nx.text||'').trim()){out.push({...nx,speaker:p.speaker,cont:false,t:p.t??nx.t});i++;continue;}
      if(!nx||(nx.speaker&&!nx.cont)||nx.h)continue;   // שם דובר לבד, בלי כלום אחריו
    }
    out.push(p);
  }
  return out;
}
export const DEFAULT_TITLE='תמליל הקלטת שיחה';
export const TITLE_PRESETS=['תמליל הקלטת שיחה','תמליל הודעת וואטסאפ','תמליל סרטון וידאו','תמליל הודעה קולית','תמליל הקלטת ישיבה','תמליל ישיבה בוידאו','תמליל שיחת זום','תמליל שיחת טלפון','תמליל הרצאה','תמליל פגישה'];
// מה מתומלל, לפי הכותרת: "ההודעה" (וואטסאפ, הודעה קולית), "הסרטון" (וידאו), אחרת "ההקלטה"
export const subjectOf=title=>/הודע/.test(title||'')?'ההודעה':/סרטון|וידאו|וידיאו/.test(title||'')?'הסרטון':'ההקלטה';
export const speakerLabel=(n,g)=>n===1?(g==='f'?'דוברת':'דובר'):'דוברים';
export async function exportWord({settings,paras,info,templateId}){
  // תיקיית הייצוא של הלקוח: מבקשים הרשאה מיד, כשהלחיצה עוד "טרייה"
  const dirP=info.folderId&&!info.returnData?prepareExportDir(info.folderId):null;
  paras=tidyParas(paras);
  if(info.kind==='meeting')paras=addMeetingGaps(paras);   // סעיף: רווח מעל. החלטה: רווח מעל ומתחת
  // תמלול חלקי: הערה בתחילת גוף התמליל (שורה בלי דובר, כמו תגית)
  if(info.rangeNote)paras=[{tag:true,text:info.rangeNote},...paras];
  // תאריך שנבחר בשדות של הדף גובר על תאריך ההקלטה שנשמר
  const vd=parseDate(info.vars&&info.vars['תאריך ההקלטה']);if(vd)info={...info,fDate:gregDate(vd)};
  // בישיבה: שם מלא ותפקיד ברשימת המשתתפים
  const fn=info.fullNames||{};
  const speakers=[...new Set(paras.filter(p=>p.speaker).map(p=>p.speaker))].map(n=>fn[n]||n);
  const m=[];
  if(info.fName)m.push(['שם הקובץ',info.fName]);
  if(speakers.length)m.push(['דוברים',speakers.join(', ')]);
  if(info.fDate)m.push(['תאריך ההקלטה',info.fDate]);
  if(info.fLen)m.push(['אורך ההקלטה',info.fLen]);
  // כותרת הדף (הקלטת שיחה, הודעת וואטסאפ, סרטון וידאו) ו"דובר/דוברת/דוברים" לפי מספר הדוברים
  const title=(info.docTitle||'').trim()||DEFAULT_TITLE;
  const spLabel=speakerLabel(speakers.length,speakers.length===1?(info.genders||{})[[...new Set(paras.filter(p=>p.speaker).map(p=>p.speaker))][0]]:'');
  const subject=subjectOf(title);
  const opts={recTime:(info.recTime||'').trim(),title,customTitle:!!(info.docTitle||'').trim(),spLabel,subject,meta:m,paras:paras.map(({speaker,text,tag,h,blank,cont})=>({speaker:cont?null:speaker,text,tag,h,blank})),speakers,fullOf:fn,order:info.order||'',workName:info.workName||'',
    header:(settings.hdr||'').trim(),footer:(settings.ftr||'').trim(),logo:settings.logo,chatBody:info.chatBody,media:info.media};
  let data,warn='';
  try{
    const b64=templateId&&templateId!=='plain'?await templateB64(templateId):(!templateId&&settings.template&&settings.template.b64)||null;
    if(b64){
      const fields=await templateFields(settings,templateId&&templateId!=='plain'?templateId:null).catch(()=>[]);
      opts.extra={...exportValues(info.vars||{},info.fDate,fields.map(f=>f.name)),'שעה':opts.recTime,'שעת ההקלטה':opts.recTime};
      opts.labels=Object.fromEntries(fields.filter(f=>f.kind==='label').map(f=>[f.name,opts.extra[f.name]||'']));
      // מי שכבר רשום בשדה אחר של הדף (בעלי תפקידים, מוזמנים, יו"ר) לא נכנס שוב לרשימת הנוכחים מהדוברים
      const others=fields.filter(f=>!f.main).map(f=>String(opts.extra[f.name]||defText(f.def)||'')).join('\n');
      if(others.trim()){
        const keep=opts.speakers.filter(n=>!listedIn(n,others));
        if(keep.length!==opts.speakers.length){
          opts.speakers=keep;
          opts.meta=opts.meta.map(([k,v])=>k==='דוברים'?[k,keep.join(', ')]:[k,v]);
        }
      }
    }
    data=b64?await buildDocxFromTemplate(b64,opts):buildDocx(opts);
  }catch(e){warn='לא הצלחתי להשתמש בדף הייצוא ('+e.message+'), ולכן הקובץ יצא בעיצוב הפשוט.';data=buildDocx(opts);}
  if(info.returnData)return {data,warn};   // ייצוא צ'אט: הקריאה מחליטה אם להוריד קובץ או ZIP
  const blob=new Blob([data],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),fileName=(info.fName||'תמליל')+'.docx';
  const dp=dirP?await dirP:{dir:null,had:false};
  const saved=await writeToDir(dp.dir,blob,fileName);
  if(saved)return (warn?warn+' ':'')+'הקובץ נשמר בתיקייה "'+saved+'".';
  triggerDL(blob,fileName);
  return warn||(dp.had?'לא הייתה הרשאה לתיקיית הלקוח, אז הקובץ ירד להורדות.':'');
}
