'use client';
// פאנל הסעיפים בישיבות: הסעיפים שכבר הוזנו בתמליל (לחיצה = קפיצה אליהם), ושדה להוספת סעיף חדש במקום שנבחר.
// רק תצוגה: ההוספה עצמה נעשית במסך העבודה (act.add), על אותן פסקאות כותרת שנוצרות כשמקלידים "סעיף 3: נושא".
import {useState} from 'react';

const KINDS=[[1,'סעיף'],[3,'תת סעיף'],[2,'החלטה']];

export default function SectionsPanel({heads,active,act,hasAudio,agenda}){
  const [title,setTitle]=useState('');
  const [lvl,setLvl]=useState(1);
  const [where,setWhere]=useState('caret');
  const go=()=>{const t=title.trim();if(!t)return;act.add(t,lvl,hasAudio?where:'caret');setTitle('');};
  // סדר היום מדף המקליט: פריטים שעוד אין להם סעיף בתמליל (השוואה לפי הטקסט בלי מספור)
  const bare=t=>String(t||'').replace(/^\d+(?:\.\d+)*\.?\s+/,'').trim();
  const have=new Set(heads.map(h=>bare(h.text)));
  const todo=(agenda||[]).filter(x=>x&&!have.has(bare(x)));
  return (
    <div className="side-card sections-card">
      <h3>סעיפים בישיבה {heads.length>0&&<span className="sec-n">({heads.length})</span>}</h3>
      {heads.length===0
        ?<p className="tip" style={{margin:'0 0 8px'}}>עוד אין סעיפים. מוסיפים כאן, או מקלידים בתמליל "סעיף 1: נושא" ו-Enter.</p>
        :<ol className="sec-list">
          {heads.map((h,i)=><li key={i} className={'lv'+h.lvl+(h.el===active?' on':'')}>
            <button type="button" onClick={()=>act.go(h.el)} title={h.text}>{h.text}</button></li>)}
        </ol>}
      {todo.length>0&&<div className="sec-agenda">
        <b>סדר יום מדף המקליט</b>
        <ul>{todo.map((x,i)=><li key={i}><button type="button" className="lnk" title="הוספה כסעיף במקום הסמן" onClick={()=>act.add(x,1,'caret')}>+ {x}</button></li>)}</ul>
        <small className="tip">הסעיף נכנס במקום הסמן; אחרי ההוספה הוא יורד מהרשימה.</small>
      </div>}
      <div className="sec-add">
        <div className="sec-kinds" role="group" aria-label="סוג הכותרת">
          {KINDS.map(([v,l])=><button type="button" key={v} className={'chip'+(lvl===v?' on':'')} onClick={()=>setLvl(v)}>{l}</button>)}
        </div>
        <input className="search" value={title} placeholder={lvl===2?'נוסח ההחלטה':'נושא הסעיף'} onChange={e=>setTitle(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();go();}}}/>
        <div className="sec-where">
          <label><input type="radio" name="secwhere" checked={where==='caret'} onChange={()=>setWhere('caret')}/> במקום הסמן בתמליל</label>
          {hasAudio&&<label><input type="radio" name="secwhere" checked={where==='play'} onChange={()=>setWhere('play')}/> במקום שבו ההקלטה עומדת</label>}
        </div>
        <button type="button" className="btn btn-primary btn-sm" disabled={!title.trim()} onClick={go}>הוספה לתמליל</button>
        <p className="tip" style={{margin:'6px 0 0'}}>המספור מתעדכן לבד. הכותרת נכנסת לייצוא כמו סעיף שהוקלד.</p>
      </div>
    </div>
  );
}
