'use client';
import InstallButton from '../components/InstallButton.js';
import UpdateBanner from '../components/UpdateBanner.js';
import LearnReviewHost from '../components/LearnReviewHost.js';
import {useEffect,useState,useCallback,useRef} from 'react';
import {sb,loadRules,loadSettings,saveSettings,getWork,updateWork,workStamp,deleteRules} from '../lib/db.js';
import {staleInert} from '../lib/ruleCleanup.js';
import {DEFAULT_KW,OLD_DEFAULT_KW,setRepeatKeep} from '../lib/engine.js';
import {cleanLearnedAfter} from '../lib/numbers.js';
import {DEFAULT_LEARN} from '../lib/learn.js';
import FixTab from '../components/FixTab.js';
import PairTab from '../components/PairTab.js';
import MemoryTab from '../components/MemoryTab.js';
import SettingsTab from '../components/SettingsTab.js';
import HomePage from '../components/home/HomePage.js';
import ArchivePage from '../components/home/ArchivePage.js';
import WorkScreen from '../components/WorkScreen.js';
import ExportPage from '../components/ExportPage.js';
import AutocorrectPage from '../components/AutocorrectPage.js';
import ClientsPage from '../components/ClientsPage.js';
import ChatExport from '../components/ChatExport.js';
import {countOpenFlags} from '../lib/openFlags.js';
import {matches} from '../lib/shortcuts.js';
import {loadAutocorrect,upsertAutocorrect} from '../lib/autocorrect.js';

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
  const [tab,setTab]=useState('works');
  const [historyState,setHistoryState]=useState(null);
  const owner=session?.user?.id;
  const historyModel=owner&&historyState?.owner===owner?historyState.model:null;
  useEffect(()=>{setHistoryState(null);},[owner]);
  const onHistoryModel=model=>setHistoryState(owner&&model?{owner,model}:null);
  const [moreOpen,setMoreOpen]=useState(false);
  const [work,setWork]=useState(null);
  const [audioFile,setAudioFile]=useState(null);
  const [rules,setRules]=useState([]);
  const [settings,setSettingsState]=useState(DEFAULT_SETTINGS);
  const [loadErr,setLoadErr]=useState('');
  const saveTimer=useRef(null);
  const setRef=useRef(settings);setRef.current=settings;

  // Ctrl+S: שומר את העבודה מיד, במקום שהדפדפן ישמור את כל העמוד
  useEffect(()=>{
    const h=e=>{if(matches(setRef.current,'save',e)){e.preventDefault();window.dispatchEvent(new Event('timlul-save'));}};
    window.addEventListener('keydown',h,true);return()=>window.removeEventListener('keydown',h,true);
  },[]);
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
    loadSettings().then(d=>{
      if(d)setSettingsState({...DEFAULT_SETTINGS,...d});
      // דצמבר 2026, החלטה של ליאת: תיקון הופך לאוטומטי אחרי 2 תיקונים (במקום 3). פעם אחת, אחר כך ההגדרות שלה קובעות
      if(d&&(d.learnV||0)<2)setTimeout(()=>setSettings({autoMin:Math.min(+d.autoMin||2,2),autoConf:Math.min(+d.autoConf||0.75,0.75),learnV:2}),0);
      // דצמבר 2026: מילים רגישות כבויות כברירת מחדל. רשימה ששמורה בדיוק כברירת המחדל הישנה מתרוקנת פעם אחת
      if(d&&(d.kw||'').trim()===OLD_DEFAULT_KW)setTimeout(()=>setSettings({kw:''}),0);
      // מילים שנלמדו בטעות כ'מספר אחריהן בספרות' (למשל שלושה כבאים ← 3 כבאים): ניקוי חד-פעמי
      if(d){const c=cleanLearnedAfter(d);if(c)setTimeout(()=>setSettings({numStyles:c.numStyles}),0);}
    }).catch(e=>setLoadErr(e.message));
  // eslint-disable-next-line
  },[session,refreshRules]);

  // ניקוי אוטומטי, פעם ביום: תיקונים חד-פעמיים שלא חזרו חודש נמחקים מהזיכרון (לא נוגע בכללים ידניים או פעילים)
  useEffect(()=>{
    if(!session||!rules.length||!settings)return;
    try{
      const day=new Date().toISOString().slice(0,10);
      if(localStorage.getItem('fixai.purge')===day)return;
      localStorage.setItem('fixai.purge',day);
      const th={...DEFAULT_LEARN,...Object.fromEntries(['autoConf','autoMin','flagConf'].filter(k=>settings[k]!=null).map(k=>[k,+settings[k]]))};
      const dead=staleInert(rules,th);
      if(dead.length)deleteRules(dead.map(r=>r.id)).then(()=>refreshRules()).catch(()=>{});
    }catch(e){}
  // eslint-disable-next-line
  },[session,rules.length>0,!!settings]);

  // חריגים לכלל הפסיק בין מילים זהות: זמינים לכל המנוע מיד
  useEffect(()=>{setRepeatKeep(settings);},[settings&&settings.repeatKeepAll,settings&&settings.repeatKeep]);

  // כל שינוי בהגדרות נשמר במסד אחרי שנייה, כך שזה זמין בכל מחשב
  const setSettings=useCallback(patch=>{
    setSettingsState(prev=>{
      const next={...prev,...patch};
      clearTimeout(saveTimer.current);
      saveTimer.current=setTimeout(()=>{saveTimer.current=null;saveSettings(next).catch(e=>setLoadErr(e.message));},800);
      return next;
    });
  },[]);

  // העבודה הפתוחה: משותפת למסך העבודה ולמסך הסקירה
  const openWork=useCallback(async(id,toTab)=>{
    try{
      const w=await getWork(id);
      setWork(w);setAudioFile(null);localStorage.setItem('timlul-work',id);
      if(toTab)setTab(toTab);
    }catch(e){setLoadErr(e.message);localStorage.removeItem('timlul-work');}
  },[]);
  useEffect(()=>{
    if(!session)return;
    const id=localStorage.getItem('timlul-work');
    // חוזרים למסך שהיה פתוח לפני הרענון (לא תמיד לבית)
    const saved=localStorage.getItem('timlul-tab');
    const ok=['works','work','fix','pair','memory','export','archive','clients','ac','settings'];
    const needsWork=['work','fix','export'];
    const back=saved&&ok.includes(saved)?saved:null;
    if(id)getWork(id).then(w=>{setWork(w);if(back&&needsWork.includes(back))setTab(back);}).catch(()=>localStorage.removeItem('timlul-work'));
    if(back&&!needsWork.includes(back))setTab(back);
  },[session]);
  useEffect(()=>{if(session)localStorage.setItem('timlul-tab',tab);},[tab,session]);
  // ערכת העיצוב שנבחרה בהגדרות
  useEffect(()=>{document.documentElement.dataset.page=tab;},[tab]);
  useEffect(()=>{const t=settings.theme||'brand';const h=document.documentElement;if(t&&t!=='classic')h.dataset.theme=t;else delete h.dataset.theme;},[settings.theme]);
  const workRef=useRef(null);workRef.current=work;
  const settingsRef=useRef(settings);settingsRef.current=settings;
  // שמירות של העבודה שעוד בדרך לענן: בזמן הזה לא מושכים גרסה "חדשה" (זו שלנו)
  const inflight=useRef(0);
  const saveWork=useCallback(async patch=>{
    const id=workRef.current&&workRef.current.id;
    if(!id)return;
    // בכל שמירת טקסט נשמר גם מספר הסימונים הפתוחים, כדי שדף הבית יציג אותו בלי לטעון את הטקסט
    if(patch.html!=null){
      let n=null;try{n=countOpenFlags(patch.html,settingsRef.current&&settingsRef.current.opts);}catch{}
      if(n!=null)patch={...patch,meta:{...((workRef.current&&workRef.current.meta)||{}),...(patch.meta||{}),openFlags:n}};
    }
    setWork(w=>w&&w.id===id?{...w,...patch}:w);
    inflight.current++;
    try{
      const updated_at=await updateWork(id,patch);
      setWork(w=>w&&w.id===id?{...w,updated_at}:w);
    }finally{inflight.current--;}
  },[]);

  // עבודה מכמה מחשבים: כשחוזרים לחלון, מושכים את מה שהשתנה במחשב אחר (הגדרות, כללים, והעבודה הפתוחה)
  const [rev,setRev]=useState(0);
  const lastSync=useRef(0);
  useEffect(()=>{
    if(!session)return;
    const sync=async()=>{
      if(document.visibilityState!=='visible'||Date.now()-lastSync.current<4000)return;
      lastSync.current=Date.now();
      if(!saveTimer.current)loadSettings().then(d=>{if(d&&!saveTimer.current)setSettingsState({...DEFAULT_SETTINGS,...d});}).catch(()=>{});
      refreshRules();
      const w=workRef.current;if(!w)return;
      try{
        // שמירה שעוד בדרך מהמחשב הזה: לא נוגעים
        await new Promise(r=>setTimeout(r,600));
        const st=await workStamp(w.id);
        const cur=workRef.current;
        if(inflight.current)return;
        // השוואה של שוויון ולא של "מאוחר יותר", כי השעון בשני מחשבים לא תמיד זהה
        if(st&&cur&&cur.id===w.id&&cur.updated_at&&Date.parse(st)!==Date.parse(cur.updated_at)){
          const fresh=await getWork(w.id);
          setWork(x=>x&&x.id===fresh.id?fresh:x);setRev(n=>n+1);
        }
      }catch(e){}
    };
    document.addEventListener('visibilitychange',sync);window.addEventListener('focus',sync);
    return()=>{document.removeEventListener('visibilitychange',sync);window.removeEventListener('focus',sync);};
  },[session,refreshRules]);

  // רשימת ההחלפות עברה מההגדרות לטבלה משלה: מעבירים פעם אחת מה שנשמר קודם
  useEffect(()=>{
    if(!session||!settings.autocorrect||!settings.autocorrect.length)return;
    loadAutocorrect().then(()=>upsertAutocorrect(settings.autocorrect.map(([src,dst])=>({src,dst}))))
      .then(()=>setSettings({autocorrect:null})).catch(()=>{});
  },[session,settings.autocorrect,setSettings]);

  // עבודה שעברה לארכיון, חזרה ממנו או נמחקה: העבודה הפתוחה מתעדכנת
  const movedWork=(id,meta,status)=>setWork(w=>w&&w.id===id?{...w,meta,...(status?{status}:{})}:w);
  const goneWork=id=>{if(workRef.current&&workRef.current.id===id){setWork(null);localStorage.removeItem('timlul-work');}};
  if(session===undefined)return null;
  if(!session)return (<><header className="top"><h1>מתקן תמלול לומד</h1><p>המרכז הישראלי לתמלול והקלטה</p></header><Login/></>);

  const MAIN_TABS=['works','work','clients','export','archive'];
  const T=[['works','בית'],['work','מסך עבודה'],['clients','לקוחות'],['fix',work?'סקירה':'תיקון תמליל'],
    ['pair','למידה מזוג קבצים'],['export','ייצוא'],['chat','צ\'אט וואטסאפ'],['ac','החלפות אוטומטיות'],['archive','ארכיון'],['memory','הזיכרון ('+rules.filter(r=>r.source!=='manual').length+')'],['settings','הגדרות']];
  return (
    <>
      {tab!=='work'&&<header className="top">
        <h1>מתקן תמלול לומד</h1>
        <p>מנקה את הפלט של תוכנת התמלול, ולומד מכל תיקון שלך לזהות את הטעויות שלה מראש</p>
      </header>}
      <UpdateBanner/>
      <LearnReviewHost/>
      <nav className="tabs">
        {T.filter(([k])=>MAIN_TABS.includes(k)).map(([k,l])=><button key={k} data-k={k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}</button>)}
        {(()=>{const rest=T.filter(([k])=>!MAIN_TABS.includes(k));const cur=rest.find(([k])=>k===tab);
          return <span className="more-tabs">
            <button data-k={cur?cur[0]:'settings'} className={cur?'on':''} onClick={()=>setMoreOpen(o=>!o)}>{cur?cur[1]:'עוד'} ▾</button>
            {moreOpen&&<><div className="more-shade" onClick={()=>setMoreOpen(false)}/><div className="more-menu">
              {rest.map(([k,l])=><button key={k} data-k={k} className={tab===k?'on':''} onClick={()=>{setTab(k);setMoreOpen(false);}}>{l}</button>)}</div></>}
          </span>;})()}
        {work&&<span className="curwork"><button className="cw-open" title="חזרה למסך העבודה של העבודה הזו" onClick={()=>setTab('work')}>{work.name}</button> <button className="btn-ghost btn" title="סגירת העבודה"
          onClick={()=>{setWork(null);localStorage.removeItem('timlul-work');if(tab==='work')setTab('works');}}>✕</button></span>}
        <span className="who"><InstallButton/>{session.user.email} <button className="btn-ghost btn" onClick={()=>sb().auth.signOut()}>יציאה</button></span>
      </nav>
      {loadErr&&<p className="err" style={{padding:'10px 24px'}}>שגיאה מול מסד הנתונים: {loadErr}</p>}
      {tab==='works'&&<HomePage rules={rules} settings={settings} setSettings={setSettings} refreshRules={refreshRules} currentId={work&&work.id} onOpen={openWork}
        onMoved={movedWork} onGone={goneWork}
        onRenamed={(id,name)=>setWork(w=>w&&w.id===id?{...w,name}:w)}
        onCreated={(w,file)=>{setWork(w);setAudioFile(file);localStorage.setItem('timlul-work',w.id);setTab('work');}}/>}
      {tab==='archive'&&<ArchivePage settings={settings} onOpen={openWork} onMoved={movedWork} onGone={goneWork}/>}
      {tab==='work'&&!work&&<div className="wrap one"><div className="card" style={{textAlign:'center',padding:'40px 20px'}}>
        <h2 style={{justifyContent:'center'}}>אין עבודה פתוחה</h2>
        <p className="hint">מסך העבודה מציג עבודה אחת. בוחרים עבודה ברשימה, או יוצרים חדשה.</p>
        <div className="row" style={{justifyContent:'center'}}><button className="btn btn-primary" onClick={()=>setTab('works')}>לרשימת העבודות</button></div>
      </div></div>}
      {tab==='work'&&work&&<WorkScreen key={work.id+':'+rev} work={work} rules={rules} historyModel={historyModel} settings={settings} setSettings={setSettings}
        refreshRules={refreshRules} audioFile={audioFile} onAudioFileChange={setAudioFile} onSave={saveWork} goReview={()=>setTab('fix')} goExport={()=>setTab('export')}/>}
      {work?(tab==='fix'&&<FixTab key={work.id+':'+rev} work={work} onSaveWork={saveWork} rules={rules} settings={settings} setSettings={setSettings} refreshRules={refreshRules}/>)
        :<div style={{display:tab==='fix'?'block':'none'}}><FixTab key="free" rules={rules} settings={settings} setSettings={setSettings} refreshRules={refreshRules}/></div>}
      {tab==='pair'&&<PairTab rules={rules} settings={settings} setSettings={setSettings} refreshRules={refreshRules}/>}
      {tab==='memory'&&<MemoryTab rules={rules} settings={settings} setSettings={setSettings} refreshRules={refreshRules} historyModel={historyModel} onHistoryModel={onHistoryModel}/>}
      {tab==='export'&&<ExportPage key={work?work.id+':'+rev:'none'} work={work} settings={settings} setSettings={setSettings} rules={rules} refreshRules={refreshRules} onSaveWork={saveWork} goWork={()=>setTab('work')}/>}
      <div style={{display:tab==='chat'?'block':'none'}}><ChatExport settings={settings} active={tab==='chat'} onCreated={(w,file)=>{setWork(w);setAudioFile(file);localStorage.setItem('timlul-work',w.id);setTab('work');}}/></div>
      {tab==='clients'&&<ClientsPage settings={settings} setSettings={setSettings}/>}
      {tab==='ac'&&<div className="wrap one"><AutocorrectPage settings={settings} setSettings={setSettings}/></div>}
      {tab==='settings'&&<SettingsTab settings={settings} setSettings={setSettings}/>}
    </>
  );
}
