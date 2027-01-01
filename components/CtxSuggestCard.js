'use client';
// הצעות הקשר למילים תקינות שתיקנת שוב ושוב באותו הקשר. אישור קובע את ההקשר כתיקון קבוע, דחייה מסתירה את ההצעה.
import {useEffect,useState,useMemo} from 'react';
import {loadDict,isWord} from '../lib/hebDict.js';
import {updateRule} from '../lib/db.js';
import {suggestContexts,suggKey,approvePatch} from '../lib/ctxSuggest.js';

export default function CtxSuggestCard({rules,settings,setSettings,refreshRules}){
  const [ready,setReady]=useState(false);const [err,setErr]=useState('');
  useEffect(()=>{loadDict().then(()=>setReady(true)).catch(()=>{});},[]);
  const list=useMemo(()=>ready?suggestContexts(rules,isWord,settings.ctxRejected):[],[rules,ready,settings.ctxRejected]);
  if(!list.length)return null;
  async function ok(s){try{await updateRule(s.id,approvePatch(s.r,s.key));await refreshRules();}catch(e){setErr(e.message);}}
  function no(s){setSettings({ctxRejected:[...(settings.ctxRejected||[]),suggKey(s.r,s.key)].slice(-500)});}
  return (
    <div className="card">
      <h3>הצעות הקשר</h3>
      <p className="hint">מילים תקינות בעברית שתיקנת יותר מפעם באותו הקשר ולא השארת שם. אישור קובע את התיקון רק בהקשר הזה (תמיד), ודחייה מסתירה את ההצעה. שום דבר לא משתנה בלי אישור.</p>
      {list.map(s=><div key={s.id+s.key} className="row" style={{alignItems:'center'}}>
        <span style={{flex:1}}><b>{s.wrong} ← {s.right}</b> {s.label} ({s.fixed} פעמים)</span>
        <button className="btn btn-sm" onClick={()=>ok(s)}>אישור</button>
        <button className="btn btn-ghost btn-sm" onClick={()=>no(s)}>דחייה</button>
      </div>)}
      {err&&<p className="err">{err}</p>}
    </div>
  );
}
