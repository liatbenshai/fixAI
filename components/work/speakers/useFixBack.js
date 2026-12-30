'use client';
// F10: תיקון דובר לאחור. חלון של 20 הפסקאות האחרונות, ובוחרים אילו עוברות לדובר אחר (אפשר גם כמאומת).
// הועבר מ-WorkScreen.js בלי שינוי התנהגות. החלון עצמו ב-components/work/FixSpeakerRun.js.
import {useState} from 'react';
import {paraOf,spOf,bodyText,setSpeakerOn} from '../dom.js';
import {spParas as spParasOf} from './lines.js';
import {isVerified} from '../dom.js';
import {similarCandidates} from '../../../lib/similarFix.js';

export function useFixBack({ed,ensureSpeaker,snapSp,recount,dirty,setMsg,refreshSamples}){
  const spParas=()=>spParasOf(ed);
  // F10: תיקון דובר לאחור
  const [fix,setFix]=useState(null);
  const [similar,setSimilar]=useState(null);
  function openFix(){
    if(!ed.current)return;
    const ps=spParas();if(!ps.length)return;
    const sel=getSelection();const range=sel.rangeCount&&ed.current.contains(sel.anchorNode)?sel.getRangeAt(0).cloneRange():null;
    let ix=range?ps.indexOf(paraOf(range.startContainer,ed.current)):-1;
    if(ix<0){const all=[...ed.current.querySelectorAll('p')];const cp=range?paraOf(range.startContainer,ed.current):null;ix=cp?ps.filter(q=>all.indexOf(q)<all.indexOf(cp)).length-1:ps.length-1;}
    if(ix<0)ix=0;
    const from=Math.max(0,ix-19);
    const win=ps.slice(from,ix+1);
    setFix({ps:win,range,lines:win.map((p,k)=>({i:k,speaker:spOf(p).textContent.replace(/:\s*$/,''),text:bodyText(p).trim().slice(0,90)}))});
  }
  function closeFix(){const f=fix;setFix(null);if(f&&f.range)setTimeout(()=>{ed.current.focus({preventScroll:true});const s=getSelection();s.removeAllRanges();s.addRange(f.range);},0);}
  function applyFix(idxs,name,ver){
    const sp=ensureSpeaker(name);
    snapSp(`${idxs.length} פסקאות ל${name}`);
    // לפני השינוי: מי היה הדובר של כל פסקה, ואיפה היא בתמליל, כדי להציע פסקאות דומות
    const all=spParas();
    const before=all.map(p=>({speaker:spOf(p).textContent.replace(/:\s*$/,''),man:!!p.dataset.spman,ver:isVerified(p)}));
    const fixed=idxs.map(k=>{const p=fix.ps[k];return {k:all.indexOf(p),was:p&&spOf(p)?spOf(p).textContent.replace(/:\s*$/,''):''};}).filter(f=>f.k>=0&&f.was);
    idxs.forEach(k=>{const p=fix.ps[k];if(p&&p.isConnected)setSpeakerOn(p,sp,true,!!ver);});
    const cand=similarCandidates(before,fixed).filter(k=>before[k].speaker!==name);
    if(cand.length)setSimilar({name,ver:!!ver,ps:cand.map(k=>all[k]),lines:cand.map((k,i)=>({i,speaker:before[k].speaker,text:bodyText(all[k]).trim().slice(0,90)}))});
    recount();dirty();setMsg(`${idxs.length} פסקאות עברו ל"${name}"${ver?' (מאומת ✔)':''}. אפשר לבטל בכרטיס הדוברים.`);
    closeFix();setTimeout(refreshSamples,300);
  }
  // הצעה: פסקאות סמוכות של אותו דובר קודם. רק מה שמסומן עובר
  function applySimilar(idxs){
    const sm=similar;setSimilar(null);if(!sm||!idxs.length)return;
    const sp=ensureSpeaker(sm.name);snapSp(`${idxs.length} פסקאות דומות ל${sm.name}`);
    idxs.forEach(k=>{const p=sm.ps[k];if(p&&p.isConnected)setSpeakerOn(p,sp,true,sm.ver);});
    recount();dirty();setMsg(`${idxs.length} פסקאות דומות עברו גם הן ל"${sm.name}". אפשר לבטל בכרטיס הדוברים.`);
  }
  return {fix,openFix,closeFix,applyFix,similar,applySimilar,closeSimilar:()=>setSimilar(null)};
}
