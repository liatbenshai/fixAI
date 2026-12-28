'use client';
import {bodyXml,NS} from './docx.js';
import {SPK_RE,W,all,paraText,textOf} from './templateDom.js';
import {buildAtMarker,fillSpeakerList,isMarkP,markerMode} from './templateMarker.js';
import {buildFromSample,dropSampleHeadings,headingInfo} from './templateSample.js';
import {fillPlaceholders,setLabelValue,renameSpeakersLabel,fillTimeLabels} from './templateFields.js';
export {defText,PLACEHOLDERS} from './templateFields.js';
/* ייצוא על דף הלוגו של המשרד.
   הקובץ שהועלה בהגדרות (docx או dotx) משמש כתבנית: הלוגו, הכותרות, השוליים, הגופנים,
   מספור השורות ומספרי העמודים נשארים כמו שהם.

   שלושה מצבים, לפי מה שיש בגוף הקובץ:
   1. תמליל לדוגמה (פסקאות "שם:<Tab>טקסט"): המערכת לומדת ממנו את העיצוב של הכותרת,
      של שורות הפרטים, של שם הדובר ושל הטקסט, ובונה את התמליל החדש באותו עיצוב בדיוק.
      שורת "סוף ההקלטה" נשמרת בסוף.
   2. פסקה שכתוב בה {{תמליל}}: התמליל נכנס במקומה.
   3. אחרת: גוף הקובץ מוחלף בתמליל, חוץ מתמונות שמעוגנות בגוף.
   בכל המצבים, בכותרות העליונות והתחתונות מתעדכנים "שם הקובץ:" ו"מספר הזמנה:".
   ובכל מקום בקובץ אפשר לכתוב שדות כמו {{שם הקובץ}}, {{מספר הזמנה}}, {{תאריך ההקלטה}}, {{אורך ההקלטה}}, {{דוברים}},
   {{תאריך עברי}}, {{תאריך לועזי}}, וגם שדות משלך ({{סוג ישיבה}}), שממלאים בעבודה או בתיקייה (lib/fields.js). */


/* Word מקפיד על סדר האלמנטים בקובץ ההגדרות, ולכן מכניסים כל הגדרה לפני האלמנט הראשון שאמור לבוא אחריה */
const SET_BEFORE_HIDE=['activeWritingStyle','proofState','formsDesign','attachedTemplate','linkStyles','stylePaneFormatFilter','stylePaneSortMethod','documentType','mailMerge','revisionView','trackRevisions','doNotTrackMoves','doNotTrackFormatting','documentProtection','autoFormatOverride','styleLockTheme','styleLockQFSet','defaultTabStop','autoHyphenation','consecutiveHyphenLimit','hyphenationZone','doNotHyphenateCaps','showEnvelope','summaryLength','clickAndTypeStyle','defaultTableStyle','evenAndOddHeaders','bookFoldRevPrinting','bookFoldPrinting','bookFoldPrintingSheets','drawingGridHorizontalSpacing','drawingGridVerticalSpacing','displayHorizontalDrawingGridEvery','displayVerticalDrawingGridEvery','doNotUseMarginsForDrawingGridOrigin','drawingGridHorizontalOrigin','drawingGridVerticalOrigin','doNotShadeFormData','noPunctuationKerning','characterSpacingControl','printTwoOnOne','strictFirstAndLastChars','noLineBreaksAfter','noLineBreaksBefore','savePreviewPicture','doNotValidateAgainstSchema','saveInvalidXml','ignoreMixedContent','alwaysShowPlaceholderText','doNotDemarcateInvalidXml','saveXmlDataOnly','useXSLTWhenSaving','saveThroughXslt','showXMLTags','alwaysMergeEmptyNamespace','updateFields','hdrShapeDefaults','footnotePr','endnotePr','compat','docVars','rsids','mathPr','attachedSchema','themeFontLang','clrSchemeMapping','doNotIncludeSubdocsInStats','doNotAutoCompressPictures','forceUpgrade','captions','readModeInkLockDown','smartTagType','schemaLibrary','shapeDefaults','doNotEmbedSmartTags','decimalSymbol','listSeparator'];
const SET_BEFORE_UPD=SET_BEFORE_HIDE.slice(SET_BEFORE_HIDE.indexOf('hdrShapeDefaults'));
function addSetting(sd,name,val,before){
  const root=sd.documentElement;
  if([...root.childNodes].some(n=>n.nodeType===1&&n.localName===name))return false;
  const el=sd.createElementNS(W,'w:'+name);if(val!=null)el.setAttributeNS(W,'w:val',val);
  const ref=[...root.childNodes].find(n=>n.nodeType===1&&before.includes(n.localName));
  root.insertBefore(el,ref||null);
  return true;
}

// תמונות של ייצוא צ'אט: קובץ, קשר במסמך וסוג תוכן
async function addChatMedia(zip,media){
  if(!media||!media.length)return;
  const relsName='word/_rels/document.xml.rels';
  let rels=zip.file(relsName)?await zip.file(relsName).async('string'):'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  for(const m of media){
    zip.file('word/media/'+m.name,m.data);
    rels=rels.replace('</Relationships>','<Relationship Id="'+m.rid+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/'+m.name+'"/></Relationships>');
  }
  zip.file(relsName,rels);
  const ctf=zip.file('[Content_Types].xml');
  if(ctf){
    let ct=await ctf.async('string');
    for(const ext of new Set(media.map(m=>m.ext.toLowerCase()==='jpg'?'jpeg':m.ext.toLowerCase()))){
      if(!new RegExp('Extension="'+ext+'"','i').test(ct))ct=ct.replace('</Types>','<Default Extension="'+ext+'" ContentType="image/'+ext+'"/></Types>');
    }
    zip.file('[Content_Types].xml',ct);
  }
}

export async function buildDocxFromTemplate(b64,opts){
  const {default:JSZip}=await import('jszip');
  const zip=await JSZip.loadAsync(b64,{base64:true});
  const xml=await zip.file('word/document.xml').async('string');
  const dom=new DOMParser().parseFromString(xml,'application/xml');
  const body=dom.getElementsByTagNameNS(W,'body')[0];
  const kids=[...body.childNodes].filter(n=>n.nodeType===1);
  const sect=kids.find(n=>n.localName==='sectPr'&&n.namespaceURI===W);
  const paras=kids.filter(n=>n.localName==='p'&&n.namespaceURI===W);

  const mark=paras.find(n=>/\{\{\s*תמליל\s*\}\}/.test(textOf(n)));
  opts={...opts,_H:await headingInfo(zip,dom)};
  dropSampleHeadings(dom,opts._H,opts);
  const mode=opts.chatBody?null:(mark?markerMode(paras,mark):null);
  if(mode){
    // "דובר:<Tab>{{תמליל}}" (או שורת דובר נפרדת): התמליל נכנס בדיוק שם, בעיצוב של השורות האלה. כל שאר הדף נשאר
    buildAtMarker(dom,mark,opts,mode);
  }else if(!opts.chatBody&&!mark&&paras.some(p=>SPK_RE.test(paraText(p)))){
    buildFromSample(dom,body,paras,sect,opts);
  }else{
    const frag=new DOMParser().parseFromString('<w:document '+NS+'><w:body>'+(opts.chatBody||bodyXml(opts))+'</w:body></w:document>','application/xml');
    const ours=[...frag.getElementsByTagNameNS(W,'body')[0].childNodes].map(n=>dom.importNode(n,true));
    Object.entries(opts.labels||{}).forEach(([k,v])=>{if(v)setLabelValue(dom,k+':',v);});
    fillTimeLabels(dom,opts.recTime);
    const marker=mark;
    if(marker&&!opts.chatBody){ours.forEach(n=>body.insertBefore(n,marker));marker.remove();}
    else{
      kids.forEach(n=>{if(n!==sect&&!(/drawing|pict/.test(new XMLSerializer().serializeToString(n))&&!textOf(n).trim()))n.remove();});
      ours.forEach(n=>sect?body.insertBefore(n,sect):body.appendChild(n));
    }
  }
  // רשת ביטחון: שורה עם {{תמליל}} שנשארה מהדף (בתוך טבלה או תיבה, או עם סוגריים הפוכים מהקלדה מימין לשמאל,
  // למשל "אורי אור: {{תמליל}}") לא יוצאת בקובץ
  all(body,'p').filter(isMarkP).forEach(p=>{
    // תא בטבלה חייב להשאיר פסקה אחת: שם רק מרוקנים אותה
    if(p.parentNode.localName==='tc'&&all(p.parentNode,'p').length===1)all(p,'r').forEach(r=>r.remove());else p.remove();
  });
  const m0=Object.fromEntries(opts.meta);
  const values={...m0,'כותרת':opts.title||'','מספר הזמנה':opts.order||'','שם העבודה':opts.workName||m0['שם הקובץ']||'','תאריך':m0['תאריך ההקלטה']||'','תאריך ההקלטה':m0['תאריך ההקלטה']||'',
    'תאריך היום':new Date().toLocaleDateString('he-IL').replace(/\//g,'.'),...(opts.extra||{})};
  fillSpeakerList(dom,opts.speakers||[]);
  fillPlaceholders(dom,values);
  renameSpeakersLabel(dom,opts.spLabel);
  const ser=d=>{let s=new XMLSerializer().serializeToString(d);if(!s.startsWith('<?xml'))s='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+s;return s;};
  zip.file('word/document.xml',ser(dom));
  await addChatMedia(zip,opts.media);

  // כותרות עליונות ותחתונות: שם הקובץ ומספר ההזמנה של העבודה הזו
  const m=Object.fromEntries(opts.meta);
  for(const name of Object.keys(zip.files).filter(n=>/^word\/(header|footer)\d*\.xml$/.test(n))){
    const hx=new DOMParser().parseFromString(await zip.file(name).async('string'),'application/xml');
    let changed=fillPlaceholders(hx,values);
    changed=renameSpeakersLabel(hx,opts.spLabel)||changed;
    changed=setLabelValue(hx,'שם הקובץ:',m['שם הקובץ']||'')||changed;
    changed=setLabelValue(hx,'מספר הזמנה:',opts.order||'')||changed;
    Object.entries(opts.labels||{}).forEach(([k,v])=>{if(v)changed=setLabelValue(hx,k+':',v)||changed;});
    changed=fillTimeLabels(hx,opts.recTime)||changed;
    if(changed)zip.file(name,ser(hx));
  }
  // הגדרות המסמך: בלי סימוני הדקדוק והסגנון של Word, ועדכון תוכן העניינים כשהקובץ נפתח
  const stf=zip.file('word/settings.xml');
  if(stf){
    const sd=new DOMParser().parseFromString(await stf.async('string'),'application/xml');
    let ch=addSetting(sd,'hideGrammaticalErrors',null,SET_BEFORE_HIDE);
    if(/instrText[^>]*>\s*TOC\b/.test(xml))ch=addSetting(sd,'updateFields','true',SET_BEFORE_UPD)||ch;
    if(ch)zip.file('word/settings.xml',ser(sd));
  }
  // תבנית dotx הופכת למסמך רגיל
  const ctf=zip.file('[Content_Types].xml');
  if(ctf){
    const ct=(await ctf.async('string')).replace('application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml');
    zip.file('[Content_Types].xml',ct);
  }
  return await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
