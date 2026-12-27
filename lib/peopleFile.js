'use client';
import JSZip from 'jszip';

// קובץ וורד (או טקסט) עם שמות הדוברים: שורה לכל אדם. בטבלה, תאי השורה מחוברים ל"שם- תפקיד"
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
function textOf(n){
  let t='';
  const walk=x=>{
    for(const c of x.childNodes){
      if(c.namespaceURI!==W)continue;
      if(c.localName==='t')t+=c.textContent;
      else if(c.localName==='tab')t+='\t';
      else if(c.localName==='br'||c.localName==='cr')t+=' ';
      else if(c.localName!=='rPr'&&c.localName!=='pPr'&&c.localName!=='del')walk(c);
    }
  };
  walk(n);return t.trim();
}
const inTable=p=>{for(let n=p.parentNode;n;n=n.parentNode)if(n.namespaceURI===W&&n.localName==='tc')return true;return false;};
// כותרות כמו "רשימת נוכחים:" אינן אנשים
const HEAD=/[:：]\s*$|^(רשימת|נוכחים|משתתפים|חסרים|מוזמנים|שם|שמות)\b/;
export function cleanPeopleLines(text){
  return String(text||'').split(/\r?\n/).map(l=>l.replace(/[\u200e\u200f]/g,'').trim()).filter(l=>l&&!(HEAD.test(l)&&!/[-–—]/.test(l)&&l.split(/\s+/).length<4));
}
export async function readPeopleFile(file){
  if(!/\.docx$/i.test(file.name))return cleanPeopleLines((await file.text()).replace(/^﻿/,'')).join('\n');
  const zip=await JSZip.loadAsync(await file.arrayBuffer());
  const doc=new DOMParser().parseFromString(await zip.file('word/document.xml').async('string'),'application/xml');
  const body=doc.getElementsByTagNameNS(W,'body')[0];
  const out=[];
  for(const el of body.childNodes){
    if(el.namespaceURI!==W)continue;
    if(el.localName==='p')out.push(textOf(el));
    else if(el.localName==='tbl'){
      for(const tr of el.getElementsByTagNameNS(W,'tr')){
        const cells=[...tr.childNodes].filter(c=>c.localName==='tc').map(c=>[...c.getElementsByTagNameNS(W,'p')].map(textOf).filter(Boolean).join(' ')).filter(Boolean);
        if(cells.length)out.push(cells.join('- '));
      }
    }
  }
  return cleanPeopleLines(out.join('\n')).join('\n');
}
