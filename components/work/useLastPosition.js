import {useRef} from 'react';
import {fmtTime} from '../../lib/doc.js';
import {paraOf,caretOffsetIn,caretAtOffset} from './dom.js';

// המקום האחרון בהקלטה ובטקסט, לכל עבודה: שמירה בענן ובמחשב הזה, וחזרה אליו בפתיחה.
// הועבר מ-WorkScreen.js בלי שינוי התנהגות.
export function useLastPosition({ed,au,work,onSave,setMsg,focusPct,toLine}){
  const lpKey='timlul-pos-'+work.id;
  const posSaved=useRef(0),audioRestored=useRef(false);
  // המקום הידוע האחרון נשמר כל הזמן ב-ref, כי ביציאה מהמסך העורך והנגן כבר לא קיימים
  const here=useRef(null);
  function track(){
    const prev=here.current||lastPosOf()||{};
    const pos={t:prev.t||0,p:prev.p,o:prev.o};
    const x=au.current;if(x&&x.src&&x.readyState>0&&audioRestored.current)pos.t=+x.currentTime.toFixed(1);
    const sel=getSelection();
    if(ed.current&&sel.rangeCount&&ed.current.contains(sel.anchorNode)){
      const p=paraOf(sel.anchorNode,ed.current);
      // מספר הפסקה מחושב רק כששומרים (בקובץ ארוך זה סורק את כל המסמך)
      if(p){pos.el=p;pos.o=caretOffsetIn(p);}
    }
    here.current=pos;
  }
  const posOut=h=>{const {el,...o}=h||{};if(el&&ed.current){const i=[...ed.current.querySelectorAll('p')].indexOf(el);if(i>=0)o.p=i;}return o;};
  function currentPos(){track();return {...posOut(here.current),at:Date.now()};}
  function lastPosOf(){
    let loc=null;try{loc=JSON.parse(localStorage.getItem(lpKey));}catch(e){}
    const cloud=work.meta&&work.meta.lastPos;
    return [loc,cloud].filter(Boolean).sort((x,y)=>(y.at||0)-(x.at||0))[0]||null;
  }
  const workR=useRef(work);workR.current=work;
  function savePos(toCloud,force){
    const pos=currentPos();
    try{localStorage.setItem(lpKey,JSON.stringify(pos));}catch(e){}
    if(toCloud&&(force||Date.now()-posSaved.current>3000)){posSaved.current=Date.now();
      onSave({meta:{...(workR.current.meta||{}),lastPos:pos}}).catch(()=>{});}
  }
  function restorePos(){
    const lp=lastPosOf();if(!lp)return;
    here.current={t:lp.t||0,p:lp.p,o:lp.o};
    const ps=ed.current.querySelectorAll('p');const p=ps[Math.min(lp.p??-1,ps.length-1)];
    if(p&&lp.p!=null){
      ed.current.focus({preventScroll:true});caretAtOffset(p,lp.o||0);
      requestAnimationFrame(()=>{if(focusPct())toLine(p.getBoundingClientRect().top,false);else p.scrollIntoView({block:'center'});});
      p.classList.add('flash');setTimeout(()=>p.classList.remove('flash'),1500);
    }
    if(lp.t)setMsg('חזרת למקום שבו עצרת'+(lp.t?' ('+fmtTime(lp.t,true)+' בהקלטה)':'')+'.');
  }
  return {lpKey,here,audioRestored,track,posOut,lastPosOf,savePos,restorePos,workR};
}
