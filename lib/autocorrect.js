'use client';
/* החלפה אוטומטית בזמן הקלדה, כמו AutoCorrect בוורד.
   הרשימה שמורה במסד (טבלת autocorrect), כך שהיא משותפת לכל המחשבים ויכולה להכיל עשרות אלפי ערכים.
   כל ערך עובד אוטומטית גם עם תחיליות: ע'ד ← עורך דין, ולכן גם הע'ד, כע'ד, וכשע'ד וכן הלאה,
   בלי לשמור כל צורה בנפרד. */
import {useEffect,useState} from 'react';
import {sb} from './db.js';

export const DEFAULT_AUTOCORRECT=[["ע'ד",'עורך דין']];
// עד ארבע אותיות תחילית מתוך ו, ה, ב, כ, ל, מ, ש
const PREFIX_CH=/^[והבכלמש]{1,4}/;
// התווים שמסיימים מילה ומפעילים את ההחלפה
export const isTrigger=e=>!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key===' '||e.key==='Enter'||/^[,.?!:;)]$/.test(e.key));

export function lookup(word,map){
  if(map.has(word))return map.get(word);
  // באנגלית לא משנה אם הוקלד באות גדולה
  if(/[A-Z]/.test(word)&&map.has(word.toLowerCase()))return map.get(word.toLowerCase());
  const m=word.match(PREFIX_CH);
  if(m)for(let k=1;k<=m[0].length&&k<word.length;k++){const rest=word.slice(k);if(map.has(rest))return joinPrefix(word.slice(0,k),map.get(rest));}
  return null;
}
// תחילית לפני מילה באנגלית או מספר נכתבת עם מקף, כמו בהגדרות של YB: ב- WhatsApp
const joinPrefix=(p,d)=>/^[A-Za-z0-9]/.test(d)?p+'- '+d:p+d;
// ערכי פיסוק (.. ← ?) מוחלפים גם כשהם צמודים לסוף מילה: שלום.. ← שלום?
// אבל לא כשלפניהם עוד פיסוק, כדי ששלוש נקודות לא יהפכו ל-.?
const isPunctKey=k=>!/[\p{L}\p{N}]/u.test(k);
function punctSuffix(token,map){
  for(let L=Math.min(4,token.length);L>=1;L--){const suf=token.slice(-L),prev=token.slice(-L-1,-L);if(isPunctKey(suf)&&map.has(suf)&&!(prev&&isPunctKey(prev)))return {len:L,rep:map.get(suf)};}
  return null;
}

/* בודק את המילה שלפני הסמן ומחליף אותה אם היא ברשימה.
   ההחלפה נעשית כהקלדה, כך ש-Ctrl+Z מחזיר אותה. מחזיר true אם הוחלף */
export function autoCorrectAtCaret(map){
  if(!map||!map.size)return false;
  const sel=getSelection();if(!sel.rangeCount)return false;
  const r=sel.getRangeAt(0);if(!r.collapsed)return false;
  const n=r.startContainer,o=r.startOffset;
  if(n.nodeType!==3)return false;
  const before=n.data.slice(0,o);
  const m=before.match(/(^|[\s (])([^\s ]+)$/);
  if(!m)return false;
  let word=m[2];
  // גרש או מירכאות בתחילת המילה הם ציטוט, לא חלק מהמילה
  const lead=(word.match(/^["'(]+/)||[''])[0];
  let rep=word.length>lead.length?lookup(word.slice(lead.length),map):null;
  if(rep!=null)word=word.slice(lead.length);
  else{const ps=punctSuffix(m[2],map);if(!ps)return false;word=m[2].slice(-ps.len);rep=ps.rep;}
  if(rep==null||rep===word)return false;
  const wr=document.createRange();wr.setStart(n,o-word.length);wr.setEnd(n,o);
  sel.removeAllRanges();sel.addRange(wr);
  if(!document.execCommand('insertText',false,rep)){
    wr.deleteContents();const t=document.createTextNode(rep);wr.insertNode(t);
    const c=document.createRange();c.setStartAfter(t);c.collapse(true);
    sel.removeAllRanges();sel.addRange(c);
  }
  return true;
}

// המילה שלפני הסמן, או הטקסט המסומן: למילוי מהיר של "מקלידים" בהוספת ערך
export function wordAtCaret(){
  const sel=getSelection();if(!sel.rangeCount)return '';
  const r=sel.getRangeAt(0);
  if(!r.collapsed)return r.toString().trim();
  const n=r.startContainer;if(n.nodeType!==3)return '';
  const m=n.data.slice(0,r.startOffset).match(/([^\s ,.?!:;()]+)[\s\u00a0]*$/);
  return m?m[1]:'';
}

/* ---------- הרשימה: אחת לכל האפליקציה, טעינה פעם אחת ---------- */
const S={list:null,map:new Map(),err:'',subs:new Set(),loading:null};
const emit=()=>{S.map=new Map((S.list||[]).map(r=>[r.src,r.dst]));S.subs.forEach(f=>f({...S}));};
const missing=e=>/autocorrect/.test(e.message||'')&&/(does not exist|schema cache|relation)/i.test(e.message||'');
const MISSING_MSG='טבלת ההחלפות עוד לא קיימת במסד. צריך להריץ ב-Supabase את פקודת ה-SQL החדשה.';

async function uid(){const {data}=await sb().auth.getUser();return data.user&&data.user.id;}
export async function loadAutocorrect(force){
  if(S.loading&&!force)return S.loading;
  S.loading=(async()=>{
    try{
      const all=[];
      for(let from=0;;from+=1000){
        const {data,error}=await sb().from('autocorrect').select('src,dst').order('src').range(from,from+999);
        if(error)throw new Error(error.message);
        all.push(...data);if(data.length<1000)break;
      }
      S.list=all;S.err='';
    }catch(e){S.list=S.list||DEFAULT_AUTOCORRECT.map(([src,dst])=>({src,dst}));S.err=missing(e)?MISSING_MSG:e.message;}
    emit();
  })();
  return S.loading;
}
// הוספה או עדכון. rows: [{src,dst}]. מחזיר כמה נשמרו
export async function upsertAutocorrect(rows){
  const user_id=await uid();
  const clean=[...new Map(rows.map(r=>[String(r.src||'').trim(),String(r.dst||'').trim()])).entries()]
    .filter(([s,d])=>s&&d&&s!==d).map(([src,dst])=>({user_id,src,dst}));
  for(let i=0;i<clean.length;i+=1000){
    const {error}=await sb().from('autocorrect').upsert(clean.slice(i,i+1000),{onConflict:'user_id,src'});
    if(error)throw new Error(missing({message:error.message})?MISSING_MSG:error.message);
  }
  const byS=new Map((S.list||[]).map(r=>[r.src,r]));
  clean.forEach(({src,dst})=>byS.set(src,{src,dst}));
  S.list=[...byS.values()].sort((a,b)=>a.src.localeCompare(b.src));S.err='';emit();
  return clean.length;
}
export async function deleteAutocorrect(src){
  const {error}=await sb().from('autocorrect').delete().eq('src',src);
  if(error)throw new Error(error.message);
  S.list=(S.list||[]).filter(r=>r.src!==src);emit();
}
export function useAutocorrect(){
  const [st,setSt]=useState({...S});
  useEffect(()=>{S.subs.add(setSt);if(S.list===null)loadAutocorrect();else setSt({...S});return ()=>S.subs.delete(setSt);},[]);
  return st;
}

/* ---------- ייבוא מקובץ ---------- */
// שורה: "מקלידים<Tab>מוחלף" או "מקלידים=מוחלף" או "מקלידים,מוחלף"
export function parseAcText(text){
  const out=[];
  text.split(/\r?\n/).forEach(line=>{
    if(!line.trim())return;
    let parts=line.split('\t');
    if(parts.length<2)parts=line.split(/\s*=\s*/);
    if(parts.length<2)parts=line.split(',');
    if(parts.length<2)return;
    const src=parts[0].trim(),dst=parts[1].trim();
    if(src&&dst)out.push({src,dst});
  });
  return out;
}
// קובצי JSON של YB Transcriber: shortcuts.json, ייצוא קיצורים, englishShortcuts.json
export function parseAcJson(text){
  const d=JSON.parse(text);
  const clean=v=>String(v==null?'':v).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim();
  let rows=[];
  const list=Array.isArray(d)?d:(d&&Array.isArray(d.shortcuts)?d.shortcuts:null);
  if(d&&Array.isArray(d.words))rows=d.words.filter(x=>x&&x.enabled!==false&&x.hebrew&&x.english)
    .map(x=>x.direction==='toEnglish'?{src:x.hebrew,dst:x.english}:{src:x.english,dst:x.hebrew});
  else if(list)rows=list.filter(x=>x&&x.enabled!==false).map(x=>({src:x.prefix??x.src??x.abbr??x.shortcut,dst:x.expansion??x.dst??x.text??x.replacement}));
  else if(d&&typeof d==='object')rows=Object.entries(d).filter(([,v])=>typeof v==='string').map(([src,dst])=>({src,dst}));
  return rows.map(r=>({src:clean(r.src),dst:clean(r.dst)})).filter(r=>r.src&&r.dst);
}

export async function readAcFile(file){
  if(/\.json$/i.test(file.name))return parseAcJson((await file.text()).replace(/^\ufeff/,''));
  const {default:JSZip}=await import('jszip');
  if(/\.(docx|dotx)$/i.test(file.name)){
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    const doc=new DOMParser().parseFromString(await zip.file('word/document.xml').async('string'),'application/xml');
    const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const txt=n=>[...n.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join('').trim();
    const rows=[...doc.getElementsByTagNameNS(W,'tr')];
    // טבלה: עמודה ראשונה מקלידים, שנייה מוחלף (כמו בגיבוי של רשימת התיקון האוטומטי של וורד)
    if(rows.length){
      return rows.map(tr=>[...tr.getElementsByTagNameNS(W,'tc')].map(txt)).filter(c=>c.length>=2&&c[0]&&c[1])
        .map(c=>({src:c[0],dst:c[1]})).filter(r=>!/^(name|שם|מקלידים|קיצור)$/i.test(r.src));
    }
    const paras=[...doc.getElementsByTagNameNS(W,'p')].map(p=>{
      let s='';const walk=n=>{for(const c of n.childNodes){if(c.nodeType!==1)continue;if(c.localName==='t')s+=c.textContent;else if(c.localName==='tab')s+='\t';else walk(c);}};walk(p);return s;});
    return parseAcText(paras.join('\n'));
  }
  if(/\.xlsx$/i.test(file.name)){
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    const P=s=>new DOMParser().parseFromString(s,'application/xml');
    const ssF=zip.file('xl/sharedStrings.xml');
    const ss=ssF?[...P(await ssF.async('string')).getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent).join('')):[];
    const sheetName=Object.keys(zip.files).filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
    const sh=P(await zip.file(sheetName).async('string'));
    const out=[];
    [...sh.getElementsByTagName('row')].forEach(row=>{
      const cells={};
      [...row.getElementsByTagName('c')].forEach(c=>{
        const col=(c.getAttribute('r')||'').replace(/\d+/g,'');
        const v=c.getElementsByTagName('v')[0],is=c.getElementsByTagName('t')[0];
        let val=c.getAttribute('t')==='s'&&v?ss[+v.textContent]:(is?is.textContent:(v?v.textContent:''));
        cells[col]=String(val||'').trim();
      });
      if(cells.A&&cells.B)out.push({src:cells.A,dst:cells.B});
    });
    return out;
  }
  return parseAcText((await file.text()).replace(/^﻿/,''));
}
