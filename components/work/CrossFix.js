'use client';
// "תיקון חוזר בקבצי הלקוח": מה שתיקנת כאן, והאם הוא מופיע בקבצים אחרים של הלקוח שעוד לא נמסרו.
// תצוגה מקדימה לכל קובץ, החלה לפי בחירה, וביטול לכל קובץ.
import {useEffect,useState} from 'react';
import {planClient,applyToWork,undoWork} from '../../lib/crossFix.js';
import {loadDict} from '../../lib/hebDict.js';

export default function CrossFix({work,fixes,settings,auto,onClose}){
  const [items,setItems]=useState(null);const [err,setErr]=useState('');
  const [sel,setSel]=useState({});          // {workId: Set(changeId)}
  const [done,setDone]=useState({});        // {workId: {n,prevHtml}|{undone:true}}
  const [busy,setBusy]=useState('');
  useEffect(()=>{
    let dead=false;
    (async()=>{
      try{
        await loadDict();
        const r=await planClient(work,fixes,settings);
        if(dead)return;
        if(auto&&!r.length){onClose();return;}
        setItems(r);setSel(Object.fromEntries(r.map(i=>[i.work.id,new Set(i.plan.changes.map(c=>c.id))])));
      }catch(e){if(!dead)setErr('הבדיקה בקבצים האחרים נכשלה: '+e.message);}
    })();
    return ()=>{dead=true;};
  // eslint-disable-next-line
  },[]);
  const toggle=(wid,id)=>setSel(s=>{const t=new Set(s[wid]);if(t.has(id))t.delete(id);else t.add(id);return {...s,[wid]:t};});
  async function apply(it){
    const wid=it.work.id;setBusy(wid);
    try{const r=await applyToWork(it,[...sel[wid]]);setDone(d=>({...d,[wid]:r}));}
    catch(e){setErr('השמירה נכשלה: '+e.message);}
    setBusy('');
  }
  async function undo(it){
    const wid=it.work.id;setBusy(wid);
    try{await undoWork(wid,done[wid].prevHtml);setDone(d=>({...d,[wid]:{undone:true}}));}
    catch(e){setErr('הביטול נכשל: '+e.message);}
    setBusy('');
  }
  const total=(items||[]).reduce((a,i)=>a+i.plan.changes.length,0);
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" style={{width:'min(800px,96vw)'}}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>תיקון חוזר בקבצי הלקוח</h3>
        {err&&<p className="hint" style={{color:'#b33'}}>{err}</p>}
        {!items&&!err&&<p className="hint">בודקת בקבצים האחרים של הלקוח...</p>}
        {items&&!items.length&&<p className="hint">אותן טעויות לא נמצאו בקבצים אחרים של הלקוח שעוד לא נמסרו ✓</p>}
        {items&&items.length>0&&<>
          <p className="hint" style={{marginTop:0}}>התיקונים שעשית כאן ({fixes.length}) נמצאו {total} פעמים ב-{items.length} קבצים של הלקוח שעוד לא נמסרו. שום דבר לא משתנה לפני שמאשרים. כל שינוי מסומן בקובץ כמו תיקון אוטומטי, ואפשר לבטל כל קובץ.</p>
          <div style={{maxHeight:'58vh',overflow:'auto'}}>
          {items.map(it=>{const wid=it.work.id,d=done[wid];return (
            <div key={wid} style={{marginBottom:14}}>
              <b>{it.work.name} <small>({it.plan.changes.length})</small></b>
              {d&&d.n>0&&<span style={{marginInlineStart:8,color:'#2e7d32'}}>הוחלו {d.n} שינויים <button className="btn btn-ghost btn-sm" disabled={busy===wid} onClick={()=>undo(it)}>↶ ביטול</button></span>}
              {d&&d.undone&&<span style={{marginInlineStart:8}}>בוטל, הקובץ חזר כמו שהיה</span>}
              {!d&&<><table style={{marginTop:4}}><tbody>
                {it.plan.changes.map(c=>(<tr key={c.id}>
                  <td><input type="checkbox" checked={sel[wid].has(c.id)} onChange={()=>toggle(wid,c.id)}/></td>
                  <td>{c.line}</td>
                  <td className="ex">…{c.left}<s style={{color:'#b33'}}>{c.before}</s> <b style={{color:'#2e7d32'}}>{c.after}</b>{c.right}…</td></tr>))}
              </tbody></table>
              <div className="row"><button className="btn btn-run btn-sm" disabled={busy===wid||!sel[wid].size} onClick={()=>apply(it)}>{busy===wid?'שומרת...':`החלה בקובץ הזה (${sel[wid].size})`}</button></div></>}
            </div>);})}
          </div></>}
        <div className="row"><button className="btn btn-ghost" onClick={onClose}>סגירה</button></div>
      </div>
    </div>
  );
}
