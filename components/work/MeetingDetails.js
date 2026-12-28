'use client';
/* פרטי הדיון בעבודה קיימת: מי היו בדיון הזה (הרשימה שממנה מזהים דוברים) ושדות דף הייצוא (מותב, התובע, עדים...).
   אנשים מהדיון הקודם בתיקייה לא נכנסים לבד: רק מוצעים, ומוסיפים אותם בלחיצה. */
import {useState} from 'react';
import FieldsForm,{useTemplateFields} from '../FieldsForm.js';
import {inheritedVars} from '../../lib/fields.js';
import {templateIdFor} from '../../lib/templates.js';
import {isListField} from '../../lib/people.js';
import {typesOf,varsWithType} from '../../lib/meetingTypes.js';

export default function MeetingDetails({work,settings,folder,onSave,onClose}){
  const m=work.meta||{};
  const [people,setPeople]=useState(()=>(m.client||[]).map(c=>({...c})));
  const [gone,setGone]=useState(()=>m.dropped||[]);
  const fields=useTemplateFields(settings,templateIdFor(settings,{...work,meta:{...m,template:undefined}})).filter(f=>!f.main);
  const prev=((folder&&folder.client)||[]).filter(c=>(c.name||'').trim()&&!people.some(p=>p.name.trim()===c.name.trim()));
  const setP=(i,patch)=>setPeople(ps=>ps.map((p,j)=>j===i?{...p,...patch}:p));
  const remove=i=>{const p=people[i];setGone(g=>[...new Set([...g,p.name.trim(),...(p.full?[p.full]:[])].filter(Boolean))]);setPeople(ps=>ps.filter((x,j)=>j!==i));};
  const add=c=>{setPeople(ps=>[...ps,{...c}]);setGone(g=>g.filter(x=>x!==c.name&&x!==c.full));};
  function save(){
    onSave({meta:{...(work.meta||{}),client:people.filter(p=>p.name.trim()),dropped:gone}}).catch(()=>{});
    onClose();
  }
  const saveVars=v=>onSave({meta:{...(work.meta||{}),vars:v}}).catch(()=>{});
  const mTypes=typesOf(folder);const [mType,setMType]=useState(m.meetingType||'');
  const allTypes=[...new Set([...mTypes,...(m.meetingType?[m.meetingType]:[])])];
  const pickType=t=>{setMType(t);onSave({meta:{...(work.meta||{}),meetingType:t||undefined,vars:varsWithType(m.vars,fields,t)}}).catch(()=>{});};
  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="ws-modal" style={{width:'min(760px,96vw)'}}>
        <button className="ws-modal-x" onClick={onClose}>✕</button>
        <h3>פרטי הדיון</h3>
        <p className="hint" style={{marginTop:0}}>מי נכח בדיון הזה. מזהים דוברים רק מהרשימה הזו. מי שלא היה כאן: ✕.</p>
        <table className="sptable" style={{width:'100%'}}><thead><tr><th>שם</th><th>תפקיד</th><th/></tr></thead><tbody>
          {people.map((p,i)=><tr key={i}>
            <td><input type="text" value={p.name} onChange={e=>setP(i,{name:e.target.value})}/></td>
            <td><input type="text" value={p.role||''} onChange={e=>setP(i,{role:e.target.value})}/></td>
            <td><button className="btn btn-ghost btn-sm" title="לא היה בדיון הזה" onClick={()=>remove(i)}>✕</button></td></tr>)}
          {!people.length&&<tr><td colSpan={3} className="hint">אין משתתפים ברשימה.</td></tr>}
        </tbody></table>
        <button className="btn btn-ghost btn-sm" onClick={()=>setPeople(ps=>[...ps,{name:'',gender:''}])}>+ משתתף</button>
        {prev.length>0&&<p className="hint" style={{margin:'6px 0'}}>מהדיון הקודם בתיקייה (לא ברשימה): {prev.map(c=><button key={c.name} className="lnk" style={{marginInlineEnd:8}} onClick={()=>add(c)}>+ {c.full||c.name}</button>)}</p>}
        {allTypes.length>0&&<div className="row" style={{margin:'8px 0'}}><b>סוג הישיבה:</b>
          <select value={mType} onChange={e=>pickType(e.target.value)}><option value="">לא נבחר</option>{allTypes.map(t=><option key={t} value={t}>{t}</option>)}</select></div>}
        {fields.length>0&&<>
          <h4 style={{margin:'12px 0 4px'}}>שדות דף הייצוא</h4>
          <FieldsForm fields={fields} own={m.vars} inherited={inheritedVars(folder,fields)} from={folder?'התיקייה':''} dateDefault={m.fDate} onCommit={saveVars}/>
          {folder&&Object.entries(folder.vars||{}).some(([k,v])=>v&&fields.some(f=>f.name===k&&isListField(f.name,f.def)))&&<p className="hint">רשימות מהדיון הקודם לא נכנסות לבד. לכל שדה אפשר להדביק את הרשימה הנכונה.</p>}
        </>}
        <div className="row" style={{marginTop:10}}><button className="btn btn-primary" onClick={save}>שמירת המשתתפים</button></div>
      </div>
    </div>
  );
}
