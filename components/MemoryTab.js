'use client';
import {useState,useEffect,useMemo} from 'react';
import {confidence,contextRuleStatus,contextStatusFor,ctxLabel,tokens,withJobs,hasTaughtContext} from '../lib/learn.js';
import {isWord,loadDict} from '../lib/hebDict.js';
import {noiseRules} from '../lib/ruleCleanup.js';
import {updateRule,deleteRule,deleteRules,addRules,loadRules,countJobs} from '../lib/db.js';
import {triggerDL} from '../lib/files.js';
import {listPunct} from '../lib/punct.js';
import PatternsCard from './PatternsCard.js';
import AccuracyCard from './AccuracyCard.js';
import FixExportCard from './FixExportCard.js';
import CtxSuggestCard from './CtxSuggestCard.js';
import WeeklyReportCard from './WeeklyReportCard.js';

const ACT={ctx:['b-off','רק לפי הקשר'],auto:['b-auto','מתקן אוטומטית'],flag:['b-flag','מסמן לבדיקה'],off:['b-off','עוד לומד'],manual:['b-manual','מילון קבוע']};
const SRC={edit:'עריכה',pair:'זוג קבצים',manual:'ידני',foreign:'שיבוש שפה',context:'ידני לפי הקשר'};

const SIGN={'':'בלי סימן',',':'פסיק','.':'נקודה',';':'נקודה ופסיק',':':'נקודתיים','?':'סימן שאלה'};
// פיסוק שנלמד: אחרי איזו מילה הוספת או הסרת סימן. אפשר לשכוח פריט, או לבטל את התיקון האוטומטי
function PunctCard({settings,setSettings}){
  const pu=settings.punct||{};
  const rows=useMemo(()=>listPunct(pu.stats),[pu.stats]);
  if(!rows.length&&!pu.autoOff)return null;
  const forget=r=>{
    const stats={...pu.stats};const e={...stats[r.key]};delete e[r.c];
    if(Object.keys(e).length)stats[r.key]=e;else delete stats[r.key];
    setSettings({punct:{...pu,stats}});
  };
  return (<div className="card">
    <h2>פיסוק שנלמד</h2>
    <p className="hint" style={{marginTop:0}}>המערכת קלטה מהתיקונים שלך איפה מוסיפים או מורידים פסיק, נקודה ועוד. עד שנלמד טוב היא רק מציעה (בכפתור "הצעות פיסוק" במסך העבודה). רק פיסוק שתוקן בעקביות פעמים רבות מתוקן אוטומטית בעבודה חדשה. אפשר לשכוח כל פריט.</p>
    <label className="opt" style={{padding:0}}><input type="checkbox" checked={!pu.autoOff} onChange={e=>setSettings({punct:{...pu,autoOff:!e.target.checked}})}/> תיקון אוטומטי של פיסוק שנלמד היטב</label>
    <div style={{maxHeight:'40vh',overflow:'auto',marginTop:6}}><table className="memtable"><thead><tr><th>איפה</th><th>שינוי</th><th>פעמים</th><th/></tr></thead><tbody>
      {rows.map(r=>(<tr key={r.key+r.c}><td className="w">{r.where}</td><td>{SIGN[r.from]||r.from} ← {SIGN[r.to]||r.to}</td>
        <td className="cnt">{r.count} מתוך {r.total}</td><td><button className="btn btn-danger btn-sm" onClick={()=>forget(r)}>לשכוח</button></td></tr>))}
    </tbody></table></div></div>);
}

export default function MemoryTab({rules,settings,setSettings,refreshRules,historyModel,onHistoryModel}){
  const [q,setQ]=useState('');
  const [filter,setFilter]=useState('useful');
  const [jobs,setJobs]=useState(0);
  const [dictLoaded,setDictLoaded]=useState(false);
  useEffect(()=>{loadDict().then(()=>setDictLoaded(true));},[]);
  const [err,setErr]=useState('');
  const [nw,setNw]=useState({wrong:'',right:'',word:false,after:'',before:''});
  useEffect(()=>{countJobs().then(setJobs).catch(()=>{});},[rules]);
  const th=withJobs({autoConf:settings.autoConf,autoMin:settings.autoMin,flagConf:settings.flagConf},settings);

  const ruleAction=(r,t)=>contextRuleStatus(r,t,isWord);
  const list=useMemo(()=>rules.map(r=>({...r,act:ruleAction(r,th),conf:confidence(r)}))
    .filter(r=>filter==='all'||(filter==='useful'?r.act!=='off':r.act===filter))
    .filter(r=>!q||r.wrong.includes(q)||r.right.includes(q))
    .sort((a,b)=>(b.fixed-a.fixed)||(b.conf-a.conf)),[rules,q,filter,settings,dictLoaded]);// eslint-disable-line
  const count=k=>rules.filter(r=>ruleAction(r,th)===k).length;

  const act=fn=>async(...a)=>{setErr('');try{await fn(...a);await refreshRules();}catch(e){setErr(e.message);}};
  const setMode=act((id,mode)=>updateRule(id,{mode}));
  const setRight=act((id,right)=>updateRule(id,{right}));
  // תיקון חד-פעמי: נלמד, לא חזר, ועדיין לא פועל. אין סיבה להשאיר אותו בזיכרון
  const weak=useMemo(()=>rules.filter(r=>r.source!=='manual'&&r.source!=='context'&&!hasTaughtContext(r)&&ruleAction(r,th)==='off'&&(r.fixed||0)<=1),[rules,settings,dictLoaded]);// eslint-disable-line
  const cleanWeak=act(async()=>{if(!weak.length||!confirm(`למחוק ${weak.length} תיקונים חד-פעמיים שלא חזרו ולא פועלים? כללים שפועלים או שכתבת בעצמך לא נוגעים.`))return;await deleteRules(weak.map(r=>r.id));});
  const del=act(async id=>{if(confirm('למחוק את הכלל הזה מהזיכרון?'))await deleteRule(id);});
  const addManual=act(async()=>{
    if(!nw.wrong.trim())return;
    const after=tokens(nw.after).join(' '), before=tokens(nw.before).join(' ');
    if(!after&&!before){
      await addRules([{wrong:nw.wrong.trim(),right:nw.right,word:nw.word,source:'manual',mode:'always'}]);
    }else{
      // כלל לפי הקשר: המילה מתוקנת רק כשההקשר מתאים
      const wrong=tokens(nw.wrong).join(' '), right=nw.right.trim();
      const ctx={};
      if(after)ctx['a:'+after]={fixed:0,kept:0,mode:'always'};
      if(before)ctx['b:'+before]={fixed:0,kept:0,mode:'always'};
      const ex=rules.find(r=>r.wrong===wrong&&r.right===right&&r.source!=='manual');
      if(ex)await updateRule(ex.id,{contexts:{...(ex.contexts||{}),...ctx}});
      else await addRules([{wrong,right,source:'context',mode:'learn',contexts:ctx}]);
    }
    setNw({wrong:'',right:'',word:false,after:'',before:''});
  });
  const setCtxMode=act((r,key,mode)=>updateRule(r.id,{contexts:{...r.contexts,[key]:{...r.contexts[key],mode}}}));
  const delCtx=act((r,key)=>{const c={...r.contexts};delete c[key];return updateRule(r.id,{contexts:c});});
  // הקשרים שכדאי להציג: ידניים, או כאלה שמתנהגים אחרת מהכלל הכללי
  const shownCtx=r=>Object.entries(r.contexts||{}).map(([key,c])=>({key,c,act:contextStatusFor(r,key,c,th,isWord)}))
    .filter(x=>(x.c.mode&&x.c.mode!=='learn')||((x.c.fixed||0)+(x.c.kept||0)>=2&&x.act!==r.act))
    .sort((a,b)=>((b.c.fixed||0)+(b.c.kept||0))-((a.c.fixed||0)+(a.c.kept||0)));

  // ייבוא המילון מהגרסה הקודמת של העמוד (קובץ JSON שיוצא משם), או גיבוי מלא מכאן
  const importFile=act(async e=>{
    const f=e.target.files[0];e.target.value='';if(!f)return;
    const data=JSON.parse(await f.text());
    if(!Array.isArray(data))throw new Error('הקובץ אינו מילון תקין');
    const rows=data.map(d=>d.find!=null
      ?{wrong:String(d.find).trim(),right:String(d.replace||''),word:!!d.word,source:'manual',mode:'always'}
      :{wrong:d.wrong,right:d.right,word:!!d.word,source:d.source||'edit',mode:d.mode||'learn',fixed:d.fixed||0,kept:d.kept||0,examples:d.examples||[],...(d.contexts&&Object.keys(d.contexts).length?{contexts:d.contexts}:{})})
      .filter(r=>r.wrong);
    await addRules(rows);
    alert('יובאו '+rows.length+' כללים.');
  });
  // תיקונים חד-פעמיים שאינם כתיב או הקשר: קודם נשמר קובץ גיבוי (אפשר לייבא בחזרה), ואז נמחקים
  const noise=useMemo(()=>noiseRules(rules),[rules]);
  const cleanNoise=act(async()=>{
    if(!noise.length||!confirm(`להסיר ${noise.length} תיקונים שאינם כתיב או הקשר (ניסוח מחדש, החלפת מילים)? קודם יורד קובץ גיבוי שאפשר לייבא בחזרה. כללים ידניים, תיקוני כתיב וכללים עם הקשר לא נוגעים.`))return;
    triggerDL(new Blob([JSON.stringify(noise.map(({wrong,right,word,source,mode,fixed,kept,examples,contexts})=>({wrong,right,word,source,mode,fixed,kept,examples,contexts})),null,2)],{type:'application/json'}),'גיבוי-תיקונים-שהוסרו.json');
    await deleteRules(noise.map(r=>r.id));
  });
  const exportAll=async()=>{
    const all=await loadRules();
    const out=all.map(({wrong,right,word,source,mode,fixed,kept,examples,contexts})=>({wrong,right,word,source,mode,fixed,kept,examples,contexts}));
    triggerDL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}),'גיבוי-זיכרון-תמלול.json');
  };

  return (
    <div className="wrap one">
      <div className="card">
        <h2>מה המערכת יודעת</h2>
        <div className="stats">
          <div className="stat"><b>{count('auto')}</b><span>מתוקנות אוטומטית</span></div>
          <div className="stat"><b>{count('flag')}</b><span>מסומנות לבדיקה</span></div>
          <div className="stat"><b>{count('off')}</b><span>עוד לומדת</span></div>
          <div className="stat"><b>{count('manual')}</b><span>מילון קבוע</span></div>
          <div className="stat"><b>{jobs}</b><span>עבודות שנלמדו</span></div>
        </div>
        <p className="hint">כל טעות מקבלת ביטחון לפי כמה פעמים תיקנת אותה, מול כמה פעמים אותה מילה הופיעה והשארת אותה. תיקון אוטומטי נדרש לעמוד גם בשער הראיות: מילה שלא זוהתה במילון, תיקון בשתי עבודות מזוהות לפחות וללא ראיה סותרת בהקשר. מילים תקינות מוצעות בהקשר; כלל שאישרת במפורש נשמר. אפשר לקבוע לכל כלל ידנית: תמיד לתקן, רק לסמן, או לכבות.</p>
        <div className="row">
          <input className="search" placeholder="חיפוש מילה" value={q} onChange={e=>setQ(e.target.value)}/>
          <select value={filter} onChange={e=>setFilter(e.target.value)} className="search" style={{minWidth:150}}>
            <option value="useful">רק מה שפועל</option><option value="all">הכול</option><option value="auto">מתקן אוטומטית</option><option value="flag">מסמן לבדיקה</option>
            <option value="ctx">רק לפי הקשר</option><option value="off">עוד לומד / כבוי</option><option value="manual">מילון קבוע</option>
          </select>
          {weak.length>0&&<button className="btn btn-ghost btn-sm" onClick={cleanWeak}>ניקוי תיקונים חד-פעמיים ({weak.length})</button>}
          {noise.length>0&&<button className="btn btn-ghost btn-sm" onClick={cleanNoise}>הסרת תיקונים שאינם כתיב או הקשר ({noise.length})</button>}
          <button className="btn btn-ghost btn-sm" onClick={exportAll}>גיבוי הזיכרון לקובץ</button>
          <label className="btn btn-ghost btn-sm">ייבוא מילון או גיבוי<input type="file" accept=".json" hidden onChange={importFile}/></label>
        </div>
        {err&&<p className="err">{err}</p>}
      </div>
      <PatternsCard rules={rules} settings={settings} historyModel={historyModel} onHistoryModel={onHistoryModel}/>
      <WeeklyReportCard/>
      <AccuracyCard settings={settings}/>
      <FixExportCard rules={rules} refreshRules={refreshRules}/>
      <CtxSuggestCard rules={rules} settings={settings} setSettings={setSettings} refreshRules={refreshRules}/>

      <div className="card">
        <h2>הוספת תיקון ידני</h2>
        <p className="hint">בלי הקשר: נכנס למילון הקבוע ומוחל תמיד, כמו בגרסה הקודמת. עם הקשר: המילה מתוקנת רק כשאחריה או לפניה מופיעות המילים שכתבת, למשל "הושאר" ל"אושר" רק כשאחריה "פה אחד".</p>
        <div className="row">
          <input className="search" placeholder="למצוא" value={nw.wrong} onChange={e=>setNw({...nw,wrong:e.target.value})}/>
          <input className="search" placeholder="להחליף ב־" value={nw.right} onChange={e=>setNw({...nw,right:e.target.value})}/>
          <input className="search" placeholder="רק כשאחריה (לא חובה)" value={nw.after} onChange={e=>setNw({...nw,after:e.target.value})}/>
          <input className="search" placeholder="רק כשלפניה (לא חובה)" value={nw.before} onChange={e=>setNw({...nw,before:e.target.value})}/>
          {!nw.after&&!nw.before&&<label className="opt" style={{padding:0}}><input type="checkbox" checked={nw.word} onChange={e=>setNw({...nw,word:e.target.checked})}/><span>מילה שלמה</span></label>}
          <button className="btn btn-primary btn-sm" onClick={addManual}>+ הוספה</button>
        </div>
      </div>

      {setSettings&&<PunctCard settings={settings} setSettings={setSettings}/>}
      <div className="card">
        <table className="memtable">
          <thead><tr><th>התוכנה כותבת</th><th>נכון</th><th>תוקן</th><th>נשאר</th><th>ביטחון</th><th>מה קורה</th><th>הגדרה</th><th></th></tr></thead>
          <tbody>
            {!list.length&&<tr><td colSpan={8} className="empty">אין עדיין כללים. המערכת לומדת מכל תמליל שתתקני ומכל זוג קבצים שתעלי.</td></tr>}
            {list.map(r=>(
              <tr key={r.id}>
                <td className="w">{r.wrong}<small>{SRC[r.source]||r.source}{r.examples&&r.examples[0]?' · '+r.examples[0]:''}</small>
                  {shownCtx(r).map(({key,c,act:ca})=>(
                    <div key={key} className="ctxrow">
                      <span className={'badge '+ACT[ca][0]}>{ctxLabel(key)}: {ca==='auto'?'מתקן':ca==='flag'?'מסמן':'לא מתקן'}</span>
                      {c.mode!=='always'&&<span className="ex">תוקן {c.fixed||0}, נשאר {c.kept||0}</span>}
                      <select value={c.mode||'learn'} onChange={e=>setCtxMode(r,key,e.target.value)}>
                        <option value="learn">לפי הלמידה</option><option value="always">תמיד לתקן</option><option value="flag">רק לסמן</option><option value="off">לא לתקן כאן</option></select>
                      <button className="btn btn-danger btn-sm" onClick={()=>delCtx(r,key)}>✕</button>
                    </div>))}</td>
                <td><input type="text" defaultValue={r.right} onBlur={e=>{if(e.target.value!==r.right)setRight(r.id,e.target.value);}}/></td>
                <td className="cnt">{r.source==='manual'?'':r.fixed}</td>
                <td className="cnt">{r.source==='manual'?'':r.kept}</td>
                <td className="cnt">{r.source==='manual'||(r.source==='context'&&!r.fixed)?'':Math.round(r.conf*100)+'%'}</td>
                <td><span className={'badge '+ACT[r.act][0]}>{r.act==='off'&&r.mode==='off'?'כבוי':ACT[r.act][1]}</span></td>
                <td>{r.source==='manual'
                  ?<select value={r.mode==='off'?'off':'always'} onChange={e=>setMode(r.id,e.target.value)}><option value="always">פעיל</option><option value="off">כבוי</option></select>
                  :<select value={r.mode} onChange={e=>setMode(r.id,e.target.value)}>
                    <option value="learn">לפי הלמידה</option><option value="always">תמיד לתקן</option>
                    <option value="flag">רק לסמן</option><option value="off">כבוי</option></select>}</td>
                <td><button className="btn btn-danger btn-sm" onClick={()=>del(r.id)}>מחיקה</button></td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
