'use client';
// חלון "מה היה שונה": מה שהמערכת רוצה ללמוד מהתיקונים בעבודה, ואישור לפני שזה נכנס לזיכרון
import {useEffect,useState} from 'react';
import {registerLearnHost} from '../lib/askLearn.js';

export default function LearnReviewHost(){
  const [req,setReq]=useState(null);   // {prop,resolve}
  useEffect(()=>registerLearnHost(prop=>new Promise(resolve=>setReq({prop,resolve}))),[]);
  if(!req)return null;
  return <Review key={req.prop.items.length+'-'+req.prop.punct} prop={req.prop} done={a=>{req.resolve(a);setReq(null);}}/>;
}

function Review({prop,done}){
  const [sel,setSel]=useState(()=>new Set(prop.items.map(i=>i.key)));
  const [punct,setPunct]=useState(true),[nums,setNums]=useState(true);
  const gk=g=>g.was+'>'+g.now;
  const [spSel,setSpSel]=useState(()=>new Set((prop.spgroups||[]).map(gk)));
  const toggleSp=k=>setSpSel(s=>{const t=new Set(s);if(t.has(k))t.delete(k);else t.add(k);return t;});
  const toggle=k=>setSel(s=>{const t=new Set(s);if(t.has(k))t.delete(k);else t.add(k);return t;});
  const total=sel.size+spSel.size+(prop.punct&&punct?1:0)+(prop.nums&&nums?1:0);
  const answer=()=>done({approved:[...sel],spApproved:[...spSel],punct:!!prop.punct&&punct,nums:!!prop.nums&&nums});
  return (
    <div className="ws-modal-bg">
      <div className="ws-modal" style={{width:'min(780px,96vw)'}}>
        <h3>מה היה שונה מהתמלול של ה-AI</h3>
        <p className="hint" style={{marginTop:0}}>אלה התיקונים שעשית ושהמערכת רוצה ללמוד מהם. רק מה שמסומן נכנס לזיכרון. מה שתורידי ממנו הסימון לא יוצע שוב.</p>
        <div className="row" style={{marginTop:0}}>
          <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set(prop.items.map(i=>i.key)))}>לסמן הכול</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>setSel(new Set())}>לבטל הכול</button></div>
        <div style={{maxHeight:'50vh',overflow:'auto',marginTop:6}}>
          <table><thead><tr><th/><th>החלפה</th><th>כמה פעמים</th><th>דוגמה</th></tr></thead><tbody>
            {prop.items.map(i=>(<tr key={i.key}>
              <td><input type="checkbox" checked={sel.has(i.key)} onChange={()=>toggle(i.key)}/></td>
              <td><s style={{color:'#b33'}}>{i.wrong}</s> ← <b style={{color:'#2e7d32'}}>{i.right}</b>{i.isNew?<span className="new"> חדש</span>:<small> (מחזק כלל קיים, תוקן עד היום {i.fixedBefore})</small>}</td>
              <td>{i.count}</td>
              <td className="ex">{i.example}</td></tr>))}
            {(prop.spgroups||[]).map(g=>(<tr key={gk(g)}>
              <td><input type="checkbox" checked={spSel.has(gk(g))} onChange={()=>toggleSp(gk(g))}/></td>
              <td>דוברים: <s style={{color:'#b33'}}>{g.was}</s> ← <b style={{color:'#2e7d32'}}>{g.now}</b></td>
              <td>{g.n}</td>
              <td className="ex">המערכת שייכה {g.n} פסקאות ל{g.was} ותיקנת ל{g.now}. בזיהוי הבא Claude יקבל את זה כדוגמה לטעות.</td></tr>))}
            {prop.punct?<tr><td><input type="checkbox" checked={punct} onChange={e=>setPunct(e.target.checked)}/></td>
              <td colSpan={3}>פיסוק: {prop.punct} תיקוני פסיק או נקודה (נלמדים לפי המילים שסביב)</td></tr>:null}
            {prop.nums?<tr><td><input type="checkbox" checked={nums} onChange={e=>setNums(e.target.checked)}/></td>
              <td colSpan={3}>{prop.nums}</td></tr>:null}
          </tbody></table></div>
        <div className="row"><button className="btn btn-run" onClick={answer}>ללמוד את המסומן ({total})</button>
          <button className="btn btn-ghost" onClick={()=>done(null)}>לא ללמוד כלום עכשיו</button></div>
      </div>
    </div>
  );
}
