'use client';
// חלון "החלת הכללים של היום": רשימת השינויים שהכללים העדכניים היו עושים בתמליל, לאישור לפני שמשנים
import {useState} from 'react';

const KIND={a:'תיקון שנלמד',f:'חשוד, לבדיקה',dict:'מילון קבוע',ah:'מחיקת "אה" (ישיבה)',sp:'שגיאת כתיב (Claude)',pn:'פיסוק שנלמד',v:'התאמת גוף בפועל'};

export default function ApplyRules({plan,onApply,onClose,title,hint,emptyText}){
  const [sel,setSel]=useState(()=>new Set(plan.changes.filter(c=>!c.reviewOnly&&c.kind!=='sp'&&c.kind!=='v').map(c=>c.id)));
  const toggle=id=>setSel(s=>{const t=new Set(s);if(t.has(id))t.delete(id);else t.add(id);return t;});
  const nA=plan.changes.filter(c=>c.kind!=='f').length,nF=plan.changes.length-nA;
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" style={{width:'min(760px,96vw)'}}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>{title||'החלת הכללים של היום'}</h3>
        {!plan.changes.length?<p className="hint">{emptyText?emptyText:title?'לא נמצאו שגיאות כתיב ברורות ✓':'אין מה לעדכן: כל מה שהמערכת יודעת היום כבר מתאים לתמליל הזה ✓'}</p>:<>
        {hint?<p className="hint" style={{marginTop:0}}>{hint}</p>:title?<p className="hint" style={{marginTop:0}}>נמצאו {plan.changes.length} הצעות לבדיקה. ההצעות הלשוניות אינן מסומנות מראש; אשרי רק מה שתואם להקלטה. כל שינוי שיוחל מסומן בתמליל, ואפשר לבטל הכול.</p>:
        <p className="hint" style={{marginTop:0}}>אלה המקומות שבהם מה שנלמד מאז שהעבודה נפתחה היה משנה את התמליל: {nA} תיקונים{nF?` ו-${nF} חשודים שיסומנו לבדיקה (בלי לשנות את הטקסט)`:''}. אפשר להוריד את הסימון ממה שלא רוצים. כל שינוי מסומן בתמליל כמו בעיבוד הראשון, ואפשר להחזיר אותו מ"לבדיקה" או לבטל הכול.</p>}
        <div className="row" style={{marginTop:0}}>
          <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set(plan.changes.map(c=>c.id)))}>לסמן הכול</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set())}>לבטל הכול</button></div>
        <div style={{maxHeight:'50vh',overflow:'auto',marginTop:6}}><table><thead><tr><th/><th>שורה</th><th>השינוי</th><th>סוג</th></tr></thead><tbody>
          {plan.changes.map(c=>(<tr key={c.id}>
            <td><input type="checkbox" checked={sel.has(c.id)} onChange={()=>toggle(c.id)}/></td>
            <td>{c.line}</td>
            <td className="ex">…{c.left}{c.kind==='f'?<mark>{c.before}</mark>:<><s style={{color:'#b33'}}>{c.before}</s> <b style={{color:'#2e7d32'}}>{c.after}</b></>}{c.right}…
              {c.kind==='f'&&<small style={{display:'block'}}>אולי צריך משהו אחר כאן. יסומן לבדיקה</small>}
              {c.risks?.length>0&&<small style={{display:'block'}}>בדיקה נדרשת: {c.risks.join(', ')}</small>}
              {c.why&&<small style={{display:'block'}}>{c.why}</small>}</td>
            <td style={{whiteSpace:'nowrap'}}><small>{KIND[c.kind]}</small></td></tr>))}
        </tbody></table></div>
        <div className="row"><button className="btn btn-run" disabled={!sel.size} onClick={()=>onApply([...sel])}>החלה ({sel.size})</button>
          <button className="btn btn-ghost" onClick={onClose}>ביטול</button></div></>}
      </div>
    </div>
  );
}
