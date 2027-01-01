'use client';
// ייצוא תיקוני הטקסט של המערכת לבדיקה, ואבחון חינמי של הטעויות החוזרות. קריאה בלבד, בלי Claude ובלי עלות.
import {useState} from 'react';
import {listWorks,getWork,updateRule} from '../lib/db.js';
import {parasOfWork} from '../lib/dryRun.js';
import {triggerDL} from '../lib/files.js';
import {buildChanges,toCsv,diagnoseFixes,diagnosisText,weakRules} from '../lib/fixExport.js';

const finalOf=w=>parasOfWork(w).filter(p=>p.text).map(p=>p.text).join(' ');
const okWork=w=>(w.raw||'').trim()&&(w.baseline||'').trim();

const OFFKEY='fixai.rulesOffByDiag';
const loadOff=()=>{try{return JSON.parse(localStorage.getItem(OFFKEY)||'[]');}catch(e){return [];}};

export default function FixExportCard({rules,refreshRules}){
  const [pick,setPick]=useState({});const [offList,setOffList]=useState(loadOff);const [ruleMsg,setRuleMsg]=useState('');
  const [list,setList]=useState(null);const [sel,setSel]=useState('');
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');const [res,setRes]=useState(null);
  const [onlyDiff,setOnlyDiff]=useState(true);const [ctx,setCtx]=useState(4);const [maxChars,setMaxChars]=useState(60);
  async function load(){setErr('');try{setList(await listWorks());}catch(e){setErr(e.message);}}
  async function one(id){
    const w=await getWork(id);
    if(!okWork(w))throw new Error('בעבודה "'+(w.name||'')+'" לא נשמר הטקסט הגולמי או תוצאת הכללים (עבודות ישנות או כאלה שנמחקו).');
    return {name:w.name||'ללא שם',rows:buildChanges({raw:w.raw,baseline:w.baseline,final:finalOf(w),rules:rules||[],ctx:Math.max(ctx,1)+2})};
  }
  async function run(all){
    setErr('');setRes(null);
    try{
      if(!all&&!sel){setErr('צריך לבחור עבודה.');return;}
      setBusy('בודקת...');
      const ids=all?list.filter(w=>w.status==='done').slice(0,15).map(w=>w.id):[sel];
      const out=[];
      for(const id of ids){setBusy('בודקת '+(out.length+1)+' מתוך '+ids.length);try{out.push(await one(id));}catch(e){if(!all)throw e;}}
      if(!out.length)throw new Error('לא נמצאה עבודה עם הטקסט הגולמי ותוצאת הכללים.');
      const rows=out.flatMap(o=>o.rows.map(r=>({...r,work:o.name})));
      const weak=weakRules(rows,rules||[]);
      setPick(Object.fromEntries(weak.map(w=>[w.id,w.wrong>w.kept])));
      setRes({rows,names:out.map(o=>o.name),d:diagnoseFixes(rows),weak});
    }catch(e){setErr(e.message);}
    setBusy('');
  }
  function dlCsv(){
    const csv=toCsv(res.rows,{onlyDiff,ctx,maxChars:maxChars||0});
    triggerDL(new Blob([csv],{type:'text/csv;charset=utf-8'}),'תיקוני-טקסט.csv');
  }
  function dlDiag(){triggerDL(new Blob(['﻿'+diagnosisText(res.d,res.names.join(', '))],{type:'text/plain;charset=utf-8'}),'אבחון-תיקוני-טקסט.txt');}
  async function turnOff(){
    const ids=res.weak.filter(w=>pick[w.id]).map(w=>w.id);if(!ids.length)return;
    try{
      const prev=loadOff();
      for(const id of ids){const r=(rules||[]).find(x=>x.id===id);if(!r||r.source==='manual')continue;
        if(!prev.some(p=>p.id===id))prev.push({id,mode:r.mode||'learn',rule:r.wrong+' ← '+r.right});
        await updateRule(id,{mode:'off'});}
      localStorage.setItem(OFFKEY,JSON.stringify(prev));setOffList(prev);
      if(refreshRules)await refreshRules();
      setRes({...res,weak:res.weak.filter(w=>!ids.includes(w.id))});setRuleMsg('כובו '+ids.length+' כללים. אפשר להחזיר אותם למטה.');
    }catch(e){setErr(e.message);}
  }
  async function restore(){
    try{for(const p of offList)await updateRule(p.id,{mode:p.mode});
      localStorage.setItem(OFFKEY,'[]');setOffList([]);if(refreshRules)await refreshRules();setRuleMsg('הכללים הוחזרו למצב שהיו בו.');}catch(e){setErr(e.message);}
  }
  const d=res&&res.d;
  return (
    <div className="card">
      <h3>ייצוא תיקוני טקסט ואבחון טעויות</h3>
      <p className="hint">משווה שלושה נוסחים של העבודה: הטקסט הגולמי מה-AI, מה שהמערכת שינתה, והנוסח הסופי שלך. לכל שינוי רואים אם הוא נשאר, בוטל או שונה, ומי שינתה אותו (איזה כלל). שינויים שהוספת בעצמך מופיעים בנפרד. הכול מחושב בדפדפן, בלי Claude ובלי עלות. את הקובץ אפשר להעביר לבדיקה.</p>
      {!list?<div className="row"><button className="btn btn-ghost btn-sm" onClick={load}>בחירת עבודה</button></div>:
        <div className="row">
          <select value={sel} onChange={e=>{setSel(e.target.value);setRes(null);}}><option value="">בחרי עבודה</option>{list.map(w=><option key={w.id} value={w.id}>{w.name||'ללא שם'}{w.status==='done'?' (גמורה)':''}</option>)}</select>
          <button className="btn btn-ghost btn-sm" disabled={!sel||!!busy} onClick={()=>run(false)}>{busy||'בדיקת העבודה'}</button>
          <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={()=>run(true)} title="עד 15 העבודות הגמורות האחרונות, לאבחון טעויות חוזרות">אבחון כל העבודות האחרונות</button>
        </div>}
      {err&&<p className="err">{err}</p>}
      {ruleMsg&&<p className="hint">{ruleMsg}</p>}
      {offList.length>0&&<div className="row"><span className="hint">{offList.length} כללים כבויים מהאבחון.</span><button className="btn btn-ghost btn-sm" onClick={restore}>החזרת כולם</button></div>}
      {d&&<div style={{marginTop:8}}>
        <p><b>{d.total}</b> שינויים של המערכת: {d.kept} נשארו, {d.reverted} בוטלו, {d.modified} שונו. ועוד {d.added} שינויים שהוספת.</p>
        {d.causes.length>0?d.causes.map(c=><div key={c.id} style={{marginTop:8}}>
          <b>{c.label}</b>: {c.id==='user'?`${c.added} שינויים שלך`:`בוטלו ${c.reverted}, שונו ${c.modified}, נשארו ${c.kept} (${c.wrongPct}% לא התקבלו)`}
          {c.top.map((p,i)=><div key={i} style={{fontSize:13}}>{p.n}× "{p.from}" ← "{p.to}"{p.final!==p.to?` (אצלך: "${p.final}")`:''}{p.rule?` [${p.rule}]`:''}</div>)}
          <div className="hint">פתרון מוצע: {c.fix}</div>
        </div>):<p className="hint">לא נמצאו שינויים שלא התקבלו.</p>}
        {res.weak&&res.weak.length>0&&<div style={{marginTop:10}}>
          <b>כללים שנלמדו ובוטלו או שונו בעבודות האלה</b>
          <p className="hint">הסימון נקבע מראש לכללים שבוטלו יותר ממה שנשארו. כיבוי לא מוחק כלום ואפשר להחזיר. כללים ידניים שלך לא מופיעים כאן ולא נפגעים.</p>
          {res.weak.slice(0,40).map(w=><label key={w.id} className="opt" style={{padding:0}}><input type="checkbox" checked={!!pick[w.id]} onChange={e=>setPick({...pick,[w.id]:e.target.checked})}/><span>{w.rule} (בוטל או שונה {w.wrong}, נשאר {w.kept})</span></label>)}
          <div className="row"><button className="btn btn-sm" onClick={turnOff}>כיבוי הכללים המסומנים</button></div>
        </div>}
        <hr style={{margin:'12px 0'}}/>
        <div className="row">
          <label className="opt" style={{padding:0}}><input type="checkbox" checked={onlyDiff} onChange={e=>setOnlyDiff(e.target.checked)}/><span>רק מה שלא נשאר (בוטל, שונה, נוסף)</span></label>
          <label className="opt" style={{padding:0}}><span>מילות הקשר&nbsp;</span><select value={ctx} onChange={e=>setCtx(+e.target.value)}><option value={0}>בלי</option><option value={2}>2</option><option value={4}>4</option><option value={6}>6</option></select></label>
          <label className="opt" style={{padding:0}}><span>קיצור תאים&nbsp;</span><select value={maxChars} onChange={e=>setMaxChars(+e.target.value)}><option value={0}>בלי</option><option value={30}>30 תווים</option><option value={60}>60 תווים</option><option value={120}>120 תווים</option></select></label>
        </div>
        <p className="hint">הקיצור חשוב כשזה תוכן של לקוחות: בלי הקשר ועם תאים קצרים הקובץ מכיל רק את המילים שהשתנו.</p>
        <div className="row"><button className="btn btn-sm" onClick={dlCsv}>הורדת קובץ התיקונים (CSV)</button><button className="btn btn-ghost btn-sm" onClick={dlDiag}>הורדת האבחון (טקסט)</button></div>
      </div>}
    </div>
  );
}
