'use client';
// "בדיקת דפוסים בעבודות ישנות": תיקונים שחזרו בכמה עבודות, מקובצים ע"י Claude, ואישור לפני שכלל נכנס
import {useState} from 'react';
import {listJobsForMining,listWorksForMining,addRules} from '../lib/db.js';
import {newAgg,addJobs,finishAgg} from '../lib/jobPatterns.js';
import {readParas,finalContentOf} from '../lib/doc.js';
import {postJson} from '../lib/postJson.js';
import {ruleKey} from '../lib/learn.js';

const KIND={recognition:'זיהוי שגוי של התוכנה',spelling:'כתיב',terms:'מונחים',names:'שמות',style:'סגנון',other:'אחר'};

export default function PatternsCard({rules,settings,refreshRules}){
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');const [msg,setMsg]=useState('');
  const [res,setRes]=useState(null);   // {patterns, pairs}
  const [sel,setSel]=useState(new Set());
  async function run(){
    setErr('');setMsg('');setRes(null);setBusy('קורא עבודות...');
    try{
      // כל העבודות, בחלקים של 20: קודם מה שנלמד (טבלת jobs), ואחר כך עבודות שעוד לא למדו מהן
      const agg=newAgg();let total=0;
      for(let from=0;from<1000;from+=20){
        const part=await listJobsForMining(20,from);
        total+=addJobs(agg,part);
        setBusy(`משווה עבודות... ${total}`);await new Promise(r=>setTimeout(r,0));
        if(part.length<20)break;
      }
      for(let from=0;from<400;from+=20){
        const part=await listWorksForMining(20,from);
        const conv=part.map(w=>{const d=document.createElement('div');d.innerHTML=w.html||'';return {baseline:w.baseline,final:finalContentOf(readParas(d),settings||{})};});
        total+=addJobs(agg,conv);
        setBusy(`משווה עבודות... ${total}`);await new Promise(r=>setTimeout(r,0));
        if(part.length<20)break;
      }
      const jobs={length:total};
      const pairs=finishAgg(agg,rules,total);
      if(!pairs.length){setMsg(`בדקתי ${jobs.length} עבודות ולא מצאתי תיקון שחזר בכמה עבודות.`);setBusy('');return;}
      setBusy('Claude מקבץ לדפוסים...');
      const j=await postJson('/api/patterns',{pairs});
      const have=new Set(rules.map(r=>ruleKey(r.wrong,r.right)));
      const by=new Map(pairs.map(p=>[ruleKey(p.wrong,p.right),p]));
      // רק הצעות שמקורן בזוגות שנשלחו ושעוד אין להם כלל
      const patterns=(j.patterns||[]).map(p=>({...p,rules:(p.rules||[]).filter(r=>by.has(ruleKey(r.wrong,r.right))&&!have.has(ruleKey(r.wrong,r.right)))}));
      setRes({patterns,pairs:by,jobs:jobs.length});
      setSel(new Set());
    }catch(e){setErr(e.message);}
    setBusy('');
  }
  const toggle=k=>setSel(s=>{const t=new Set(s);if(t.has(k))t.delete(k);else t.add(k);return t;});
  async function add(){
    try{
      const rows=[...sel].map(k=>{const p=res.pairs.get(k);return {wrong:p.wrong,right:p.right,source:'pattern',mode:'learn',word:false,fixed:p.jobs,kept:0,examples:p.example?[p.example]:[]};});
      await addRules(rows);await refreshRules();
      setMsg(`נוספו ${rows.length} כללים. הם יתוקנו לבד לפי הספים שבהגדרות.`);setRes(null);setSel(new Set());
    }catch(e){setErr(e.message);}
  }
  return (
    <div className="card">
      <h2>בדיקת דפוסים בעבודות ישנות</h2>
      <p className="hint">המערכת עוברת על כל העבודות שלך, שנלמדו ושעוד לא, מוצאת תיקונים שחזרו בכמה עבודות שונות (ככל שיש יותר עבודות הסף עולה, כדי שתיקון חד-פעמי לא ייחשב דפוס), ו-Claude מקבץ אותם לדפוסים. שום דבר לא נכנס לזיכרון בלי שתסמני ותאשרי.</p>
      <div className="row"><button className="btn btn-run" disabled={!!busy} onClick={run}>{busy||'בדיקת דפוסים'}</button></div>
      {err&&<p className="err">{err}</p>}{msg&&<p className="hint">{msg}</p>}
      {res&&(!res.patterns.length?<p className="hint">לא נמצאו דפוסים חדשים להציע.</p>:<>
        {res.patterns.map((p,n)=>(<div key={n} className="lg" style={{marginTop:8}}>
          <b>{p.title}</b> <span className="tag">{KIND[p.kind]||p.kind}</span>
          <p className="ex" style={{margin:'4px 0'}}>{p.explanation}</p>
          {p.rules.length?<table className="memtable"><tbody>{p.rules.map(r=>{const k=ruleKey(r.wrong,r.right),o=res.pairs.get(k);return (
            <tr key={k}><td><input type="checkbox" checked={sel.has(k)} onChange={()=>toggle(k)}/></td>
              <td><s style={{color:'#b33'}}>{r.wrong}</s> ← <b style={{color:'#2e7d32'}}>{r.right}</b>{!r.safe&&<small> (זהירות: המילה יכולה להיות תקינה)</small>}</td>
              <td className="cnt">{o.jobs} עבודות, {o.count} פעמים</td><td className="ex">{o.example}</td></tr>);})}</tbody></table>
            :<p className="ex">אין כאן כלל חדש להצעה.</p>}
        </div>))}
        <div className="row"><button className="btn btn-run" disabled={!sel.size} onClick={add}>הוספה לזיכרון ({sel.size})</button></div></>)}
    </div>
  );
}
