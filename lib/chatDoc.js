/* מסמך ה-Word של צ'אט וואטסאפ, בפורמט שליאת קבעה (דצמבר 2026, "צאט WhatsApp עם מורדי - חלק 1 מתוך 5"):
   כותרת, שם הקובץ, משתתפים, פלטפורמה, שתי שורות הסבר באדום, ואז טבלה אחת: תאריך | שעה | דובר | תוכן | שם קובץ שמע.
   הקלטה קולית: בתא התוכן "אורך ההקלטה" ו"תמלול", במסגרת עבה. תמונה: בתוך התא. בסוף חלק: "המשך בחלק X מתוך Y".
   פונקציות טהורות (בלי דפדפן), כדי שאפשר לבדוק. */
import {fileKey,isAudioName} from './whatsappChat.js';

const xe=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
export const IMG_EXT=/\.(jpe?g|png)$/i;
export const dmyShort=iso=>{const [y,m,d]=iso.split('-');return `${+d}.${+m}.${y}`;};
const hms=sec=>{sec=Math.max(0,Math.round(sec||0));const p=n=>String(n).padStart(2,'0');return `${p(Math.floor(sec/3600))}:${p(Math.floor(sec/60)%60)}:${p(sec%60)}`;};

// תמלול של הקלטה לתא: דובר אחד (או בלי) - פסקה אחת רצופה; כמה דוברים - שורה לכל פסקה עם שם הדובר
export function transcriptLines(paras,sender){
  const ps=(paras||[]).filter(p=>p.text&&p.text.trim()&&!p.h);
  const sp=new Set(ps.filter(p=>p.speaker).map(p=>p.speaker));
  if(sp.size<=1)return [ps.map(p=>p.text.trim()).join(' ')];
  return ps.map(p=>p.speaker?`${p.speaker}: ${p.text.trim()}`:p.text.trim());
}

// vcf: "איש קשר: שם, טלפון"
export function vcardLine(vcf){
  const fn=(String(vcf||'').match(/^FN[^:]*:(.+)$/m)||[])[1];
  const tel=(String(vcf||'').match(/^(?:item\d+\.)?TEL[^:]*:(.+)$/m)||[])[1];
  const t=[fn,tel].map(x=>x&&x.trim()).filter(Boolean).join(', ');
  return t?'איש קשר: '+t:'';
}

// שורות הטבלה. trByKey: Map(fileKey -> {paras,dur}); files: Map(fileKey -> {text} | {img:{rid,ext,w,h}})
// opts.system: לכלול הודעות מערכת
export function chatRows(msgs,trByKey,files,opts={}){
  const rows=[];const missing=[];
  for(const m of msgs){
    if(m.system){
      if(opts.system)rows.push({date:dmyShort(m.date),time:m.time,sender:'',paras:[{text:m.text.replace(/\n/g,' ')}],file:''});
      continue;
    }
    const row={date:dmyShort(m.date),time:m.time,sender:m.sender,paras:[],file:m.file||'',voice:false,img:null};
    const key=m.file?fileKey(m.file):'';
    if(m.audio||m.omittedAudio){
      row.voice=true;
      const tr=(opts.byIndex&&opts.byIndex.get(m.i))||(key&&trByKey.get(key));
      if(tr&&tr.paras&&tr.paras.some(p=>p.text&&p.text.trim())){
        if(tr.dur)row.paras.push({text:'אורך ההקלטה: '+hms(tr.dur),bold:true});
        transcriptLines(tr.paras,m.sender).forEach((l,i)=>row.paras.push({text:(i===0?'תמלול: ':'')+l,bold:true}));
      }else{
        missing.push(m);
        row.paras.push({text:'[הקלטה קולית ללא תמליל]',bold:true});
      }
    }else if(m.file){
      const f=files&&files.get(key);
      if(m.caption)m.caption.split('\n').forEach(l=>row.paras.push({text:l}));
      if(f&&f.text)row.paras.push({text:f.text});
      if(f&&f.img)row.img=f.img;
    }else{
      m.text.split('\n').forEach(l=>row.paras.push({text:l}));
    }
    rows.push(row);
  }
  return {rows,missing};
}

// ---- XML ----
const FONT='<w:rFonts w:ascii="David" w:eastAsia="Times New Roman" w:hAnsi="David" w:hint="cs"/>';
function run(text,{bold=false}={}){
  return '<w:r><w:rPr>'+FONT+(bold?'<w:b/><w:bCs/>':'')+'<w:color w:val="000000"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:rtl/></w:rPr><w:t xml:space="preserve">'+xe(text)+'</w:t></w:r>';
}
function para(inner,{jc='both',line=360}={}){
  return '<w:p><w:pPr><w:bidi/><w:spacing w:line="'+line+'" w:lineRule="auto"/><w:jc w:val="'+jc+'"/></w:pPr>'+inner+'</w:p>';
}
function imgPara(img,n){
  const cx=2514600,cy=Math.round(cx*img.h/img.w);
  return '<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+(100+n)+'" name="Picture '+n+'"/>'
    +'<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="chat'+n+'"/><pic:cNvPicPr/></pic:nvPicPr>'
    +'<pic:blipFill><a:blip r:embed="'+img.rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
}
const W=[1410,1134,1276,4536,1838];   // כמו בדוגמה של ליאת
function cell(w,inner,borders=''){return '<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/>'+borders+'</w:tcPr>'+inner+'</w:tc>';}
const box=sz=>'<w:tcBorders>'+['top','left','bottom','right'].map(s=>'<w:'+s+' w:val="single" w:sz="'+sz+'" w:space="0" w:color="auto"/>').join('')+'</w:tcBorders>';
const centered=(t,bold)=>para(run(t,{bold}),{jc:'center',line:240});

function rowXml(r,n){
  const content=r.paras.map(p=>para(run(p.text,{bold:p.bold}))).join('')+(r.img?imgPara(r.img,n):'')||para('');
  return '<w:tr><w:trPr><w:trHeight w:val="629"/><w:jc w:val="center"/></w:trPr>'
    +cell(W[0],centered(r.date))+cell(W[1],centered(r.time))+cell(W[2],centered(r.sender))
    +cell(W[3],content,box(r.voice?18:6))+cell(W[4],centered(r.file))+'</w:tr>';
}
function headRow(){
  return '<w:tr><w:trPr><w:trHeight w:val="329"/><w:tblHeader/><w:jc w:val="center"/></w:trPr>'
    +['תאריך','שעה','דובר','תוכן','שם קובץ שמע'].map((t,i)=>cell(W[i],centered(t,true))).join('')+'</w:tr>';
}
const SEG='<w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/>';
function titleLine(text,{red=false,jc='center'}={}){
  const rpr='<w:rPr>'+SEG+'<w:b/><w:bCs/>'+(red?'<w:color w:val="FF0000"/>':'')+'<w:sz w:val="22"/><w:szCs w:val="22"/>'+(red?'':'<w:u w:val="single"/>')+'<w:rtl/></w:rPr>';
  return '<w:p><w:pPr><w:widowControl w:val="0"/><w:bidi/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="'+jc+'"/></w:pPr><w:r>'+rpr+'<w:t xml:space="preserve">'+xe(text)+'</w:t></w:r></w:p>';
}
export const CHAT_TITLE='ייצוא צ\'אט מלא - הודעות כתובות והודעות קוליות מתומללות';
export const CHAT_INTRO=['מסמך זה מציג את רצף הצ\'אט המקורי במלואו, כולל תמלול של כל ההודעות הקוליות, קבצי מדיה (תמונות, קבצי PDF וקישורים)','תמלול ההודעות הקוליות בוצע על-ידי המרכז הישראלי לתמלול והקלטה.'];

// גוף המסמך לחלק אחד. info: {fileName,participants}; part/parts: מספר החלק וכמה חלקים
export function chatBodyXml(rows,info,part=1,parts=1){
  let b=titleLine(info.title||CHAT_TITLE)+titleLine('שם הקובץ: '+info.fileName)+titleLine('משתתפים: '+info.participants)+titleLine('פלטפורמה: WhatsApp');
  b+=para('')+CHAT_INTRO.map(t=>titleLine(t,{red:true,jc:'both'})).join('')+para('');
  b+='<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="'+W.reduce((a,c)=>a+c,0)+'" w:type="dxa"/><w:jc w:val="center"/>'
    +'<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(s=>'<w:'+s+' w:val="single" w:sz="4" w:space="0" w:color="auto"/>').join('')+'</w:tblBorders>'
    +'<w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>'
    +'<w:tblGrid>'+W.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+headRow()+rows.map((r,i)=>rowXml(r,i+1)).join('')+'</w:tbl>';
  b+='<w:p><w:pPr><w:rPr><w:sz w:val="22"/></w:rPr></w:pPr></w:p>';
  if(part<parts)b+=titleLine(`המשך בחלק ${part+1} מתוך ${parts}`);
  return b;
}

// חלוקה לחלקים לפי מספר הודעות. per=0: בלי חלוקה
export function splitParts(rows,per){
  if(!per||rows.length<=per)return [rows];
  const n=Math.ceil(rows.length/per);const size=Math.ceil(rows.length/n);   // חלקים שווים בערך
  return Array.from({length:n},(_,i)=>rows.slice(i*size,(i+1)*size));
}
// תמונות של חלק: נותן לכל אחת מזהה בקובץ ומחזיר את רשימת הקבצים להוספה ל-Word
export function assignMedia(rows){
  const media=[];
  rows.forEach(r=>{
    if(r.img&&r.img.data){
      const k=media.length+1;const rid='rIdChatImg'+k;const ext=r.img.ext.toLowerCase().replace('jpg','jpeg');
      media.push({rid,name:'chatimg'+k+'.'+ext,data:r.img.data,ext});
      r.img={...r.img,rid};
    }
  });
  return media;
}
export const partName=(base,i,n)=>n>1?`${base} - חלק ${i} מתוך ${n}`:base;
export {isAudioName};
