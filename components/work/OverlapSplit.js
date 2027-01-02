'use client';
// הפרדת דיבור חופף בקטע קצר (בלחיצה). הכל בדפדפן: ההקלטה לא יוצאת מהמחשב.
// לוכד עד 20 שניות, מריץ מודל הפרדה, ומאפשר להשמיע כל דובר לחוד או את המקור לצורך השוואה.
import {useEffect,useRef,useState} from 'react';
import {pickSegment,SEG_MAX,SEG_MAX_REMOTE} from '../../lib/overlapSep.js';
import {clock} from '../../lib/range.js';
import {MODEL_SIZE_MB} from '../../lib/overlapRun.js';
import SepTrack from './SepTrack.js';
import {SEP_RATE} from '../../lib/overlapSep.js';
import OverlapActivityReview from './OverlapActivityReview.js';

const NAMES=['דובר א\' (החזק)','דובר ב\'','שאר הקולות'];

// התוצאה נשמרת מחוץ לרכיב, כדי שלא תיעלם אם הנגן נבנה מחדש
const KEEP={res:null,file:null,open:false};
export default function OverlapSplit({file,au,loop,cur,dur,setErr,tools}){
  const [st,setSt]=useState({phase:'idle',p:0,msg:''});
  const [res,setRes0]=useState(KEEP.file===file?KEEP.res:null);   // {seg,mix,srcs,single}
  const setRes=v=>{KEEP.res=v;KEEP.file=file;setRes0(v);};
  const [open,setOpen0]=useState(KEEP.open);
  const setOpen=v=>{KEEP.open=v;setOpen0(v);};
  const [prog,setProg]=useState(0);   // התקדמות ההשמעה 0..1
  const [now,setNow]=useState(null);   // איזה זרם מתנגן: 'mix' | 0 | 1
  const [remote,setRemote]=useState(false);   // האם מוגדר שרת הפרדה (Modal)
  const playStart=useRef(0),playOffset=useRef(0),play=useRef(null),ctxR=useRef(null),abort=useRef(null);
  const stop=()=>{try{play.current&&play.current.stop();}catch(e){}play.current=null;setNow(null);};
  useEffect(()=>()=>{stop();abort.current&&abort.current.abort();try{ctxR.current&&ctxR.current.close();}catch(e){}},[]); // eslint-disable-line
  useEffect(()=>{if(KEEP.file&&KEEP.file!==file){stop();setRes(null);}setSt({phase:'idle',p:0,msg:''});},[file]); // eslint-disable-line
  useEffect(()=>{import('../../lib/overlapRun.js').then(r=>r.serverOn()).then(setRemote).catch(()=>{});},[]);
  useEffect(()=>{
    if(now==null)return;let raf;
    const len=(now==='mix'?(res&&res.mix.length):(res&&res.srcs[now].length))/SEP_RATE||1;
    const tick=()=>{const c=ctxR.current;if(c)setProg(Math.min(1,(playOffset.current+c.currentTime-playStart.current)/len));raf=requestAnimationFrame(tick);};
    tick();return ()=>cancelAnimationFrame(raf);
  },[now]); // eslint-disable-line
  if(!file)return null;

  const max=remote?SEG_MAX_REMOTE:SEG_MAX;
  const seg=pickSegment({cur,dur,loop,max});
  const run=async()=>{
    stop();setRes(null);
    const ac=new AbortController();abort.current=ac;
    try{
      const rt=await import('../../lib/overlapRun.js');
      if(ac.signal.aborted)return;
      const s=pickSegment({cur,dur,loop,max});if(!s.ok){setErr&&setErr('הקטע קצר מדי להפרדה');return;}
      if(au.current)au.current.pause();
      if(!remote){
        setSt({phase:'model',p:0,msg:'טוענת את מודל ההפרדה (כ-'+MODEL_SIZE_MB+'MB, פעם אחת בלבד)'});
        await rt.getSession(p=>setSt({phase:'model',p,msg:'מורידה את מודל ההפרדה (פעם אחת בלבד)'}));
      }
      if(ac.signal.aborted)return;
      setSt({phase:'cap',p:0,msg:'קוראת את הקטע מהקובץ'});
      const mix=await rt.captureSegment(file,s.start,s.end,p=>setSt({phase:'cap',p,msg:'קוראת את הקטע מהקובץ'}),ac.signal);
      if(ac.signal.aborted)return;
      let out;
      if(remote){
        setSt({phase:'sep',p:0.5,msg:'שולחת את הקטע לשרת ההפרדה (עד כדקה)'});
        out=await rt.separateRemote(mix,ac.signal);
      }else{
        setSt({phase:'sep',p:0,msg:'מפרידה את הקולות'});
        await new Promise(r=>setTimeout(r,50));
        if(ac.signal.aborted)return;
        out=await rt.separate(mix,null,p=>setSt({phase:'sep',p,msg:'מפרידה את הקולות'}));
      }
      if(ac.signal.aborted)return;
      setRes({seg:s,mix,srcs:out.srcs,single:out.single,coactivity:out.coactivity,remoteOverlap:out.overlap});setSt({phase:'done',p:1,msg:''});setOpen(true);
    }catch(e){
      setSt({phase:'idle',p:0,msg:''});
      if(!ac.signal.aborted&&e&&e.message!=='בוטל')setErr&&setErr('ההפרדה נכשלה: '+(e.message||e));
    }
  };
  const cancel=()=>{abort.current&&abort.current.abort();setSt({phase:'idle',p:0,msg:''});};
  const playIt=(k,range=null)=>{
    if(!res)return;stop();if(au.current)au.current.pause();
    const data=k==='mix'?res.mix:res.srcs[k];
    if(!ctxR.current)ctxR.current=new (window.AudioContext||window.webkitAudioContext)();
    const ctx=ctxR.current;if(ctx.state==='suspended')ctx.resume();
    const buf=ctx.createBuffer(1,data.length,16000);buf.copyToChannel(data,0);
    const s=ctx.createBufferSource();s.buffer=buf;s.connect(ctx.destination);
    s.onended=()=>{if(play.current===s){play.current=null;setNow(null);}};
    const len=data.length/SEP_RATE,offset=Math.max(0,Math.min(len,range?.start??0));
    const end=Math.max(offset,Math.min(len,range?.end??len));
    if(end<=offset)return;
    playStart.current=ctx.currentTime;playOffset.current=offset;setProg(offset/len);
    s.start(0,offset,end-offset);play.current=s;setNow(k);
  };
  const busy=st.phase!=='idle'&&st.phase!=='done';
  return (
    <details className="eq ovl" open={open} onToggle={e=>setOpen(e.currentTarget.open)} title="מפרידה קטע קצר שבו שניים מדברים יחד, לשני קולות שאפשר להשמיע בנפרד. אפשר להשוות למקור; במצב שרת נשלח רק הקטע שנבחר.">
      <summary>🗣 הפרדת קולות חופפים{res?' •':''}</summary>
      <div className="eq-box ovl-box" dir="rtl">
        <div><b>איך מסמנים קטע:</b> מנגנים עד תחילת החפיפה ולוחצים "סימון התחלה", ממשיכים עד סופה ולוחצים "סימון סוף". בלי סימון, לוקחים 8 שניות מהמקום הנוכחי.</div>
        {tools&&<div className="ovl-btns">
          <button type="button" className="tl" onClick={tools.setA}>סימון התחלה{tools.loop.a!=null?' '+clock(tools.loop.a):''}</button>
          <button type="button" className="tl" onClick={tools.setB}>סימון סוף{tools.loop.b!=null?' '+clock(tools.loop.b):''}</button>
          {(tools.loop.a!=null||tools.loop.b!=null)&&<button type="button" className="tl" onClick={tools.clearLoop}>ניקוי</button>}
        </div>}
        <div>הקטע שיופרד: <b dir="ltr">{clock(seg.start)}–{clock(seg.end)}</b>{seg.capped?' (קוצר ל-'+SEG_MAX+' שניות)':''}. {remote?'ההפרדה רצה בשרת ולוקחת עד כדקה (עד '+SEG_MAX_REMOTE+' שניות). רק הקטע הזה נשלח, לא ההקלטה.':'זה איטי: כמה דקות לקטע של 10 שניות, והמסך ממשיך לעבוד.'}</div>
        {busy?<>
          <div>{st.msg}{' '+Math.round(st.p*100)+'%'}</div>
          <progress value={st.p} max={1}/>
          <button type="button" className="tl" onClick={cancel}>ביטול</button>
        </>:<button type="button" className="tl" onClick={run} disabled={!seg.ok}>הפרדה של הקטע הזה</button>}
        {res&&<div className="ovl-res">
          {res.single&&<div className="ovl-warn">אחד מערוצי ההפרדה חלש מאוד לפני איזון העוצמות. ייתכן שזהו דובר חלש או שאריות קול; כדאי להשוות למקור.</div>}
          <OverlapActivityReview result={res} onListen={playIt}/>
          <div className="sep-tracks">
            {res.srcs.map((d,i)=><SepTrack key={i} name={NAMES[i]||('קול '+(i+1))} data={d} playing={now===i} p={prog} onToggle={()=>now===i?stop():playIt(i)} fileName={'הפרדה-'+(i+1)}/>)}
            <SepTrack name="המקור (להשוואה)" data={res.mix} playing={now==='mix'} p={prog} onToggle={()=>now==='mix'?stop():playIt('mix')} fileName="הפרדה-מקור"/>
          </div>
        </div>}
        <small className="ovl-note">האיכות משתנה לפי ההקלטה: בישיבה עם מיקרופון אחד בחדר, הד ורעש, ההפרדה לא מושלמת ולפעמים נשארים שאריות מהדובר השני. מפרידה שני קולות בכל פעם; אם מדברים שלושה יחד, כדאי לסמן קטע קצר יותר. זה עזר להקשבה בלבד, התמלול לא משתנה.</small>
      </div>
    </details>
  );
}
