'use client';
/* ייצוא ל-Word, משותף למסך העבודה ולמסך הסקירה */
import {buildDocx} from './docx.js';
import {buildDocxFromTemplate} from './template.js';
import {templateB64} from './templates.js';
import {triggerDL} from './files.js';
import {templateFields,exportValues} from './fields.js';
import {parseDate,gregDate} from './hebdate.js';

// paras: [{speaker,text}]. info: {fName,fDate,fLen,order,workName,vars}. vars: ערכי השדות המותאמים. templateId: מזהה דף, 'plain' או null
// דובר בלי טקסט ואחריו פסקת המשך: זו אותה פסקה (קורה כשיורדים שורה מיד אחרי שם הדובר), ולכן מאחדים
export function tidyParas(paras){
  const out=[];
  for(let i=0;i<paras.length;i++){
    const p=paras[i];
    if(p.speaker&&!String(p.text||'').trim()){
      const nx=paras[i+1];
      if(nx&&!nx.speaker&&!nx.tag&&!nx.h&&String(nx.text||'').trim()){out.push({...nx,speaker:p.speaker,t:p.t??nx.t});i++;continue;}
      if(!nx||nx.speaker||nx.h)continue;   // שם דובר לבד, בלי כלום אחריו
    }
    out.push(p);
  }
  return out;
}
export async function exportWord({settings,paras,info,templateId}){
  paras=tidyParas(paras);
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
  const opts={title:'תמליל הקלטת שיחה',meta:m,paras:paras.map(({speaker,text,tag,h})=>({speaker,text,tag,h})),speakers,fullOf:fn,order:info.order||'',workName:info.workName||'',
    header:(settings.hdr||'').trim(),footer:(settings.ftr||'').trim(),logo:settings.logo};
  let data,warn='';
  try{
    const b64=templateId&&templateId!=='plain'?await templateB64(templateId):(!templateId&&settings.template&&settings.template.b64)||null;
    if(b64){
      const fields=await templateFields(settings,templateId&&templateId!=='plain'?templateId:null).catch(()=>[]);
      opts.extra=exportValues(info.vars||{},info.fDate,fields.map(f=>f.name));
      opts.labels=Object.fromEntries(fields.filter(f=>f.kind==='label').map(f=>[f.name,opts.extra[f.name]||'']));
    }
    data=b64?await buildDocxFromTemplate(b64,opts):buildDocx(opts);
  }catch(e){warn='לא הצלחתי להשתמש בדף הייצוא ('+e.message+'), ולכן הקובץ יצא בעיצוב הפשוט.';data=buildDocx(opts);}
  triggerDL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),(info.fName||'תמליל')+'.docx');
  return warn;
}
