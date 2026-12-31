'use client';
/* בדיקה לפני ייצוא: כרטיס בצד מסך העבודה עם המקומות החשודים. לחיצה על שורה קופצת אליה בתמליל.
   הבדיקה עצמה ב-lib/precheck.js */
import {useState} from 'react';
import {FoldCard} from './SideCards.js';
import {KINDS} from '../../lib/precheck.js';

export default function PreCheckCard({issues:all,only,onJump,onRecheck,onExport,onClose,fromExport,onKeepRepeat}){
  const issues=only?all.filter(x=>x.kind===only):all;
  // הצעות הפיסוק פתוחות מההתחלה, כדי שיראו אותן בלי ללחוץ
  const [open,setOpen]=useState({academy:true});
  const groups=KINDS.map(([k,title,hint])=>({k,title,hint,list:issues.filter(x=>x.kind===k)})).filter(g=>g.list.length);
  return (
    <FoldCard id="precheck" def keep cls="precheck" title={only==='academy'?'פיסוק לפי האקדמיה':'בדיקה לפני ייצוא'} extra={<button className="lnk" onClick={onClose} title="סגירה">✕</button>}>
      {!issues.length?<p className="tip">{only==='academy'?'אין הצעות פיסוק בתמליל הזה ✓ (פסיק לפני ו\' החיבור, נקודתיים לפני ציטוט, סימן שאלה/קריאה כפול)':'הכל נראה תקין ✓'}</p>
        :<p className="tip">{issues.length===1?'נמצא מקום אחד':`נמצאו ${issues.length} מקומות`} שכדאי להעיף עליהם מבט. לחיצה קופצת לשם.</p>}
      {groups.map(g=>(
        <div key={g.k} className="pc-group">
          <button className="lnk pc-head" onClick={()=>setOpen(o=>({...o,[g.k]:!o[g.k]}))}>
            {open[g.k]?'▾':'◂'} {g.title} <span className="count">{g.list.length}</span></button>
          {open[g.k]&&<ul>{g.list.slice(0,80).map((x,n)=>(
            <li key={n}><button className="lnk" onClick={()=>onJump(x)}>
              <span className="ln">{x.line}</span> {x.why?<b>{x.why}: </b>:null}{x.snip}</button>{x.kind==='repeat'&&onKeepRepeat&&<button className="lnk" title="בלי פסיק בין המילים האלה, גם בהמשך" onClick={()=>onKeepRepeat(x.word.split(' ')[0])}> ➕ חריג</button>}</li>))}
            {g.list.length>80&&<li className="ex">ועוד {g.list.length-80}…</li>}</ul>}
        </div>))}
      <div className="row" style={{marginTop:8}}>
        <button className="btn btn-ghost btn-sm" onClick={onRecheck}>לבדוק שוב</button>
        <button className="btn btn-primary btn-sm" onClick={onExport}>{fromExport&&issues.length?'לייצוא בכל זאת':'לייצוא'}</button>
      </div>
    </FoldCard>
  );
}
