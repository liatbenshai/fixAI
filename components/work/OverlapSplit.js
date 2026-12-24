'use client';
// הפרדת דיבור חופף בקטע קצר (בלחיצה). הכל בדפדפן: ההקלטה לא יוצאת מהמחשב.
// לוכד עד 20 שניות, מריץ מודל הפרדה, ומאפשר להשמיע כל דובר לחוד או את המקור לצורך השוואה.
import {useEffect,useRef,useState} from 'react';
import {pickSegment,SEG_MAX} from '../../lib/overlapSep.js';
import {clock} from '../../lib/range.js';
import {MODEL_SIZE_MB} from '../../lib/overlapRun.js';

const NAMES=['דובר א\' (החזק)','דובר ב\''];

export default function OverlapSplit({file,au,loop,cur,dur,setErr}){
  const [st,setSt]=useState({phase:'idle',p:0,msg:''});
  const [res,setRes]=useState(null);   // {seg,mix,srcs,single}
  const [now,setNow]=useState(null);   // איזה זרם מתנגן: 'mix' | 0 | 1
  const play=useRef(null),ctxR=useRef(null),abort=useRef(null);
  const stop=()=>{try{play.current&&play.current.stop();}catch(e){}play.current=null;setNow(null);};
  useEffect(()=>()=>{stop();abort.current&&abort.current.abort();try{ctxR.current&&ctxR.current.close();}catch(e){}},[]); // eslint-disable-line
  useEffect(()=>{stop();setRes(null);setSt({phase:'idle',p:0,msg:''});},[file]); // eslint-disable-line
  if(!file)return null;

  const seg=pickSegment({cur,dur,loop});
  const run=async()=>{
    stop();setRes(null);
    const ac=new AbortController();abort.current=ac;
    try{
      const rt=await import('../../lib/overlapRun.js');
      const s=pickSegment({cur,dur,loop});if(!s.ok){setErr&&setErr('הקטע קצר מדי להפרדה');return;}
      if(au.current)au.current.pause();
      setSt({phase:'model',p:0,msg:'טוענת את מודל ההפרדה (כ-'+MODEL_SIZE_MB+'MB, פעם אחת בלבד)'});
      await rt.getSession(p=>setSt({phase:'model',p,msg:'מורידה את מודל ההפרדה (פעם אחת בלבד)'}));
      setSt({phase:'cap',p:0,msg:'קוראת את הקטע מהקובץ'});
      const mix=await rt.captureSegment(file,s.start,s.end,p=>setSt({phase:'cap',p,msg:'קוראת את הקטע מהקובץ'}),ac.signal);
      setSt({phase:'sep',p:0,msg:'מפרידה את הקולות. זה לוקח בערך דקה לקטע של 15 שניות, והמסך ממשיך לעבוד'});
      await new Promise(r=>setTimeout(r,50));
      const out=await rt.separate(mix);
      setRes({seg:s,mix,srcs:out.srcs,single:out.single});setSt({phase:'done',p:1,msg:''});
    }catch(e){
      setSt({phase:'idle',p:0,msg:''});
      if(e&&e.message!=='בוטל')setErr&&setErr('ההפרדה נכשלה: '+(e.message||e));
    }
  };
  const cancel=()=>{abort.current&&abort.current.abort();setSt({phase:'idle',p:0,msg:''});};
  const playIt=k=>{
    if(!res)return;stop();if(au.current)au.current.pause();
    const data=k==='mix'?res.mix:res.srcs[k];
    if(!ctxR.current)ctxR.current=new (window.AudioContext||window.webkitAudioContext)();
    const ctx=ctxR.current;if(ctx.state==='suspended')ctx.resume();
    const buf=ctx.createBuffer(1,data.length,16000);buf.copyToChannel(data,0);
    const s=ctx.createBufferSource();s.buffer=buf;s.connect(ctx.destination);
    s.onended=()=>{if(play.current===s){play.current=null;setNow(null);}};
    s.start();play.current=s;setNow(k);
  };
  const busy=st.phase!=='idle'&&st.phase!=='done';
  return (
    <details className="eq ovl" title="מפרידה קטע קצר שבו שניים מדברים יחד, לשני קולות שאפשר להשמיע בנפרד. הכל קורה בדפדפן וההקלטה לא יוצאת מהמחשב">
      <summary>🗣 הפרדת קולות חופפים{res?' •':''}</summary>
      <div className="eq-box ovl-box" dir="rtl">
        <div>קטע: <b dir="ltr">{clock(seg.start)}–{clock(seg.end)}</b>{seg.capped?' (קוצר ל-'+SEG_MAX+' שניות)':''}.
          {' '}אפשר לסמן קטע עם "התחלה" ו"סוף" לפני הלחיצה. בלי סימון, זה הקטע שמהמקום הנוכחי.</div>
        {busy?<>
          <div>{st.msg}{st.phase!=='sep'?' '+Math.round(st.p*100)+'%':''}</div>
          <progress value={st.phase==='sep'?undefined:st.p} max={1}/>
          <button type="button" className="tl" onClick={cancel}>ביטול</button>
        </>:<button type="button" className="tl" onClick={run} disabled={!seg.ok}>הפרדה של הקטע הזה</button>}
        {res&&<div className="ovl-res">
          {res.single&&<div className="ovl-warn">נראה שבקטע הזה דיבר בעיקר אדם אחד, אז אין הרבה מה להפריד.</div>}
          <div className="ovl-btns">
            {res.srcs.map((_,i)=><button type="button" key={i} className={'tl'+(now===i?' on':'')} onClick={()=>now===i?stop():playIt(i)}>{now===i?'■ ':'▶ '}{NAMES[i]}</button>)}
            <button type="button" className={'tl'+(now==='mix'?' on':'')} onClick={()=>now==='mix'?stop():playIt('mix')}>{now==='mix'?'■ ':'▶ '}המקור (להשוואה)</button>
          </div>
        </div>}
        <small className="ovl-note">האיכות משתנה לפי ההקלטה: בישיבה עם מיקרופון אחד בחדר, הד ורעש, ההפרדה לא מושלמת ולפעמים נשארים שאריות מהדובר השני. מפרידה שני קולות בכל פעם; אם מדברים שלושה יחד, כדאי לסמן קטע קצר יותר. זה עזר להקשבה בלבד, התמלול לא משתנה.</small>
      </div>
    </details>
  );
}
