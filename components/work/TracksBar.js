'use client';
// שורת הגרסאות בנגן: ראשית וגיבויים, מעבר ביניהם, וכיול ההיסט בין הקבצים.
import {useRef,useState} from 'react';
import {fmtTime} from '../../lib/doc.js';

export default function TracksBar({tr,mainName,mainDur}){
  const inp=useRef(null),pending=useRef(null);
  const [open,setOpen]=useState(false);
  const off=tr.active?+tr.active.offset||0:0;
  const diff=tr.active&&tr.active.dur&&mainDur?Math.round(tr.active.dur-mainDur):0;
  return (
    <div className="pl-tracks" dir="rtl">
      <input ref={inp} type="file" accept="audio/*,video/*" multiple hidden onChange={e=>{
        const fs=[...e.target.files];e.target.value='';
        if(pending.current){const id=pending.current;pending.current=null;if(fs[0])tr.reopen(id,null,fs[0]);}
        else if(fs.length)tr.add(fs.map(file=>({file,handle:null})));}}/>
      <span className="pt-lbl" title="אפשר להעלות את ההקלטה הראשית ועוד גיבויים, ולעבור ביניהם תוך כדי עבודה. המקום בהקלטה נשמר במעבר">הקלטות:</span>
      <button type="button" className={'tl'+(tr.activeId==='main'?' on':'')} onClick={()=>tr.switchTo('main')} title={mainName||'ההקלטה הראשית'}>ראשית</button>
      {tr.list.map(b=>(
        <span key={b.id} className="tl-grp">
          <button type="button" className={'tl'+(tr.activeId===b.id?' on':'')+(b.loaded?'':' miss')}
            onClick={()=>{if(b.loaded)tr.switchTo(b.id);else{pending.current=tr.canPick?null:b.id;tr.reopen(b.id,inp.current);}}}
            title={b.loaded?b.name:'הקובץ '+b.name+' עוד לא נפתח במחשב הזה. לחיצה לבחירת הקובץ'}>
            {b.label}{b.loaded?'':' ⚠ לפתוח'}</button>
          {tr.activeId===b.id&&<button type="button" className="tl" onClick={()=>{if(confirm('להסיר את "'+b.label+'" מהעבודה? הקובץ עצמו לא נמחק.'))tr.remove(b.id);}} title="הסרת הגיבוי מהעבודה">✕</button>}
        </span>))}
      {tr.list.length<tr.max&&<button type="button" className="tl" onClick={()=>{pending.current=null;tr.pick(inp.current);}} title="הוספת קובצי גיבוי (אפשר לבחור כמה יחד)">+ גיבוי</button>}
      {tr.list.length>0&&<button type="button" className={'tl'+(open?' on':'')} onClick={()=>setOpen(!open)} title="כיול: אם הגיבוי מתחיל בזמן אחר מההקלטה הראשית">⚙ סנכרון</button>}
      {tr.active&&<span className="pt-off" dir="ltr" title="היסט הגיבוי ביחס לראשית">{off>0?'+':''}{off.toFixed(1)}s</span>}
      {open&&tr.active&&<div className="pt-sync">
        <div>הקבצים שמתחילים באותה נקודה מסונכרנים לבד (היסט 0). אם יש היסט: מחפשים בגיבוי את הרגע שבו היית בראשית כשעברת, ולוחצים "כיול". אפשר גם לדייק בכפתורים.</div>
        <div className="pt-btns">
          <button type="button" className="tl" onClick={()=>tr.nudge(-0.5)}>−0.5</button>
          <button type="button" className="tl" onClick={()=>tr.nudge(-0.1)}>−0.1</button>
          <button type="button" className="tl" onClick={()=>tr.nudge(0.1)}>+0.1</button>
          <button type="button" className="tl" onClick={()=>tr.nudge(0.5)}>+0.5</button>
          <button type="button" className="tl on" onClick={tr.calibrate} title="הנקודה שבה את עומדת עכשיו בגיבוי היא אותה נקודה שהיית בה בהקלטה הראשית ברגע המעבר">כיול: זו אותה נקודה</button>
          <button type="button" className="tl" onClick={()=>tr.setOffset(tr.active.id,0)}>איפוס</button>
        </div>
        {tr.active.dur&&<div>אורך הגיבוי: <bdi dir="ltr">{fmtTime(tr.active.dur,tr.active.dur>=3600)}</bdi>{Math.abs(diff)>2?' (שונה מהראשית ב-'+Math.abs(diff)+' שניות)':''}</div>}
      </div>}
    </div>
  );
}
