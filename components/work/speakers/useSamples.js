'use client';
// דגימת קול לכל דובר: בחירה אוטומטית, הצמדה ידנית, השמעה וקיצורי Ctrl+Shift+ספרה.
// הועבר מ-WorkScreen.js בלי שינוי התנהגות. הלוגיקה עצמה ב-lib/voiceSample.js, ההשמעה ב-useVoiceSample.js.
import {useEffect,useRef} from 'react';
import {fmtTime} from '../../../lib/doc.js';
import {paraOf,setVerified,isVerified} from '../dom.js';
import {pickSamples,pinFromLine,pinFromTime,okSample,sampleStillValid,whyNone} from '../../../lib/voiceSample.js';
import {useVoiceSample} from './useVoiceSample.js';
import {sampLines as sampLinesOf,spParas as spParasOf} from './lines.js';

export function useSamples({ed,au,src,dur,workId,speakers,spRef,setSpeakers,dirty,setMsg}){
  const a=()=>au.current;
  const vs=useVoiceSample({au,src,setMsg});
  const sampLines=()=>sampLinesOf(ed);
  const spParas=()=>spParasOf(ed);
  const endT=()=>{const x=a();return (x&&isFinite(x.duration)&&x.duration)||dur||null;};
  // בוחר דגימה לדוברים שאין להם דגימה שהוצמדה ידנית. לא מסמן שינוי (dirty): הדגימה נשמרת עם השמירה הבאה
  function refreshSamples(){
    if(!ed.current)return;
    const cur=spRef.current;if(!cur.length)return;
    const ex={};cur.forEach(x=>{if(x.sample)ex[x.name]=x.sample;});
    const next=pickSamples(sampLines(),endT(),ex);
    let ch=false;
    const list=cur.map(x=>{const n=next[x.name];const o=x.sample;
      if(!n&&!o)return x;
      if(n&&o&&n.t===o.t&&n.e===o.e&&!!n.pin===!!o.pin)return x;
      if(!n&&o&&o.pin)return x;
      ch=true;const y={...x};if(n)y.sample=n;else delete y.sample;return y;});
    if(ch){spRef.current=list;setSpeakers(list);}
  }
  useEffect(()=>{const t=setTimeout(refreshSamples,900);return()=>clearTimeout(t);
    // eslint-disable-next-line
  },[workId,dur,speakers.length]);
  const spIdxOfCaret=()=>{const sel=getSelection();if(!sel.rangeCount||!ed.current.contains(sel.anchorNode))return -1;const p=paraOf(sel.getRangeAt(0).startContainer,ed.current);return p?spParas().indexOf(p):-1;};
  function sampleAction(i,v){
    const s=spRef.current[i];if(!s)return;
    let n=null,msg='';
    if(v==='samp:auto'){const list=spRef.current.map((x,k)=>{if(k!==i)return x;const y={...x};delete y.sample;return y;});spRef.current=list;setSpeakers(list);refreshSamples();dirty();setMsg(`הדגימה של "${s.name}" נבחרה מחדש אוטומטית.`);return;}
    if(v==='samp:caret'){
      const ix=spIdxOfCaret(),ls=sampLines();
      if(ix<0||ls[ix].speaker!==s.name){setMsg(`הסמן צריך לעמוד בפסקה של "${s.name}". כך הדגימה באה רק מקטע שהדובר שלו ידוע.`);return;}
      n=pinFromLine(ls,ix,endT());if(!n){setMsg('לפסקה הזו אין זמן או שהיא קצרה מדי לדגימה.');return;}
      // קבעת את הפסקה כדגימה, כלומר שמעת שזה הוא: זה גם האימות שלה, פעם אחת. לא צריך לסמן "מאומת" בנפרד, והאימות נשאר גם בשאר המקומות
      const pp=spParas()[ix];let nv='';
      if(pp&&!isVerified(pp)){setVerified(pp,true);nv=' הפסקה גם סומנה כמאומתת.';}
      msg=`הפסקה הזו היא עכשיו הדגימה של "${s.name}".${nv}`;
    }else if(v==='samp:now'){
      const x=a();n=x&&src?pinFromTime(x.currentTime,endT()):null;
      if(!n){setMsg('אין הקלטה פתוחה.');return;}
      msg=`מיקום ההשמעה הנוכחי (${fmtTime(n.t,true)}) הוא עכשיו הדגימה של "${s.name}". ודאי שהדובר באמת מדבר שם.`;
    }else return;
    const list=spRef.current.map((x,k)=>k===i?{...x,sample:n}:x);spRef.current=list;setSpeakers(list);dirty();setMsg(msg);
  }
  // לפני כל השמעה בודקים שהקטע עדיין של הדובר (אחרי החלפה, איחוד או זיהוי מחדש הפסקאות עוברות לאחרים). אם לא, בוחרים מחדש
  const playSample=i=>{
    const s=spRef.current[i];if(!s)return;
    if(!sampleStillValid(sampLines(),s.name,s.sample)){
      const wasPin=!!(s.sample&&s.sample.pin);
      const list=spRef.current.map((x,k)=>{if(k!==i)return x;const y={...x};delete y.sample;return y;});spRef.current=list;setSpeakers(list);
      refreshSamples();
      if(wasPin)setMsg(`הדגימה שקבעת ל"${s.name}" כבר לא שלו (הפסקה עברה לדובר אחר), אז נבחרה אחרת.`);
    }
    const t=spRef.current[i];
    if(!t||!okSample(t.sample)){setMsg(whyNone(sampLines(),s.name));return;}
    vs.play(t.name,t.sample);
  };
  useEffect(()=>{
    const h=e=>{
      if(!e.ctrlKey||!e.shiftKey||e.altKey||e.metaKey)return;
      const m=/^Digit([0-9])$/.exec(e.code);if(!m)return;
      e.preventDefault();e.stopPropagation();
      // 0: הדובר הבא ברשימה (עובר על כולם, גם מעל תשעה). שוב ושוב עד שמגיעים למי שמחפשים
      if(m[1]==='0'){
        const list=spRef.current;if(!list.length)return;
        const at=vs.playing?list.findIndex(x=>x.name===vs.playing):lastSamp.current;
        const n=list.length;let k=(at+1)%n,g=0;
        while(g<n&&!list[k].sample){k=(k+1)%n;g++;}
        lastSamp.current=k;vs.stop();setMsg('דגימה: '+list[k].name);playSample(k);return;
      }
      playSample(+m[1]-1);
    };
    window.addEventListener('keydown',h,true);
    return()=>window.removeEventListener('keydown',h,true);
  });
  const lastSamp=useRef(-1);
  return {vs,refreshSamples,sampleAction,playSample};
}
