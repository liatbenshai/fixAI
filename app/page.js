'use client';
import {useEffect,useState,useCallback,useRef} from 'react';
import {sb,loadRules,loadSettings,saveSettings} from '../lib/db.js';
import {DEFAULT_KW} from '../lib/engine.js';
import {DEFAULT_LEARN} from '../lib/learn.js';
import FixTab from '../components/FixTab.js';
import PairTab from '../components/PairTab.js';
import MemoryTab from '../components/MemoryTab.js';
import SettingsTab from '../components/SettingsTab.js';

const DEFAULT_SETTINGS={opts:{},hdr:'המרכז הישראלי לתמלול והקלטה',ftr:'מ.י. לתמלול והקלטה בע"מ | ח.פ. 516323953',
  kw:DEFAULT_KW,logo:null,...DEFAULT_LEARN};

function Login(){
  const [email,setEmail]=useState('');const [pw,setPw]=useState('');const [err,setErr]=useState('');
  const go=async e=>{
    e.preventDefault();setErr('');
    const {error}=await sb().auth.signInWithPassword({email,password:pw});
    if(error)setErr('הכניסה נכשלה: '+error.message);
  };
  return (
    <form className="card login" onSubmit={go}>
      <h2>כניסה למתקן התמלול</h2>
      <input type="email" placeholder="אימייל" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username"/>
      <input type="password" placeholder="סיסמה" value={pw} onChange={e=>setPw(e.target.value)} autoComplete="current-password"/>
      <button className="btn btn-primary" style={{width:'100%'}}>כניסה</button>
      {err&&<p className="err">{err}</p>}
    </form>
  );
}

export default function Home(){
  const [session,setSession]=useState(undefined);
  const [tab,setTab]=useState('fix');
  const [rules,setRules]=useState([]);
  const [settings,setSettingsState]=useState(DEFAULT_SETTINGS);
  const [loadErr,setLoadErr]=useState('');
  const saveTimer=useRef(null);

  useEffect(()=>{
    sb().auth.getSession().then(({data})=>setSession(data.session));
    const {data:sub}=sb().auth.onAuthStateChange((_e,s)=>setSession(s));
    return ()=>sub.subscription.unsubscribe();
  },[]);

  const refreshRules=useCallback(async()=>{
    try{setRules(await loadRules());}catch(e){setLoadErr(e.message);}
  },[]);

  useEffect(()=>{
    if(!session)return;
    refreshRules();
    loadSettings().then(d=>{if(d)setSettingsState({...DEFAULT_SETTINGS,...d});}).catch(e=>setLoadErr(e.message));
  },[session,refreshRules]);

  // כל שינוי בהגדרות נשמר במסד אחרי שנייה, כך שזה זמין בכל מחשב
  const setSettings=useCallback(patch=>{
    setSettingsState(prev=>{
      const next={...prev,...patch};
      clearTimeout(saveTimer.current);
      saveTimer.current=setTimeout(()=>saveSettings(next).catch(e=>setLoadErr(e.message)),800);
      return next;
    });
  },[]);

  if(session===undefined)return null;
  if(!session)return (<><header className="top"><h1>מתקן תמלול לומד</h1><p>המרכז הישראלי לתמלול והקלטה</p></header><Login/></>);

  const T=[['fix','תיקון תמליל'],['pair','למידה מזוג קבצים'],['memory','הזיכרון ('+rules.filter(r=>r.source!=='manual').length+')'],['settings','הגדרות']];
  return (
    <>
      <header className="top">
        <h1>מתקן תמלול לומד</h1>
        <p>מנקה את הפלט של תוכנת התמלול, ולומד מכל תיקון שלך לזהות את הטעויות שלה מראש</p>
      </header>
      <nav className="tabs">
        {T.map(([k,l])=><button key={k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}</button>)}
        <span className="who">{session.user.email} <button className="btn-ghost btn" onClick={()=>sb().auth.signOut()}>יציאה</button></span>
      </nav>
      {loadErr&&<p className="err" style={{padding:'10px 24px'}}>שגיאה מול מסד הנתונים: {loadErr}</p>}
      <div style={{display:tab==='fix'?'block':'none'}}><FixTab rules={rules} settings={settings} refreshRules={refreshRules}/></div>
      {tab==='pair'&&<PairTab rules={rules} settings={settings} refreshRules={refreshRules}/>}
      {tab==='memory'&&<MemoryTab rules={rules} settings={settings} refreshRules={refreshRules}/>}
      {tab==='settings'&&<SettingsTab settings={settings} setSettings={setSettings}/>}
    </>
  );
}
