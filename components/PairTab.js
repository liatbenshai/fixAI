'use client';
import {useState} from 'react';
import {runPipeline} from '../lib/engine.js';
import {learnFromPair,contentOfLines,contentOfText,ruleKey,ctxLabel} from '../lib/learn.js';
import {saveLearning,saveJob} from '../lib/db.js';
import {numStylesOf,mergeNumStyles} from '../lib/numbers.js';
import {readTextFile} from '../lib/files.js';

// לימוד מעבודות שכבר הסתיימו: הפלט הגולמי של תוכנת התמלול מול קובץ הוורד הסופי
export default function PairTab({rules,settings,setSettings,refreshRules}){
  const [raw,setRaw]=useState('');const [rawName,setRawName]=useState('');
  const [fin,setFin]=useState('');const [finName,setFinName]=useState('');
  const [res,setRes]=useState(null);
  const [pick,setPick]=useState(new Set());
  const [edits,setEdits]=useState({});
  const [msg,setMsg]=useState('');const [busy,setBusy]=useState(false);

  const load=(setT,setN)=>async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;setT(await readTextFile(f));setN(f.name);setRes(null);setMsg('');};

  function compare(){
    if(!raw.trim()||!fin.trim()){alert('צריך גם את הפלט הגולמי וגם את הנוסח הסופי.');return;}
    // אותם כללים קבועים כמו בתיקון רגיל, כדי שהשוואה תמצא רק טעויות מילים ולא עיצוב
    const r=runPipeline(raw,{verbatim:true,opts:{...settings.opts,optKw:false,optForeign:false},params:settings.params,year:'',kwText:'',
      alwaysRules:rules.filter(x=>x.source==='manual'&&x.mode!=='off').map(x=>({find:x.wrong,replace:x.right,word:x.word}))});
    const base=contentOfLines(r.baseline);
    const L=learnFromPair(base,contentOfText(fin,settings.params),rules,numStylesOf(settings).after);
    const known=new Set(rules.map(x=>ruleKey(x.wrong,x.right)));
    const fresh=L.candidates.filter(c=>!known.has(ruleKey(c.wrong,c.right)));
    // חשודים כרעש: תיקון חד-פעמי של מילה שנשארה כמו שהיא הרבה פעמים
    const good=fresh.filter(c=>!((L.kept[ruleKey(c.wrong,c.right)]||0)>c.count*3));
    setPick(new Set(good.map(c=>ruleKey(c.wrong,c.right))));
    setEdits({});
    setRes({L,base,fresh,confirmed:Object.values(L.fixed).reduce((a,b)=>a+b,0)});
    setMsg('');
  }

  async function save(){
    if(!res)return;setBusy(true);
    try{
      // תיקון שערכת ידנית בטבלה נשמר כפי שתיקנת
      const L={...res.L,candidates:res.L.candidates.map(c=>{const k=ruleKey(c.wrong,c.right);return edits[k]?{...c,right:edits[k]}:c;})};
      const acc=new Set([...pick].map(k=>edits[k]?ruleKey(k.split('\u0001')[0],edits[k]):k));
      const kept={...L.kept};Object.keys(edits).forEach(k=>{if(kept[k]!=null){kept[ruleKey(k.split('\u0001')[0],edits[k])]=kept[k];}});
      L.kept=kept;
      const s=await saveLearning(rules,L,'pair',acc);
      await saveJob({name:finName||rawName||null,kind:'pair',raw,baseline:res.base,final:fin,summary:{...s,changed:L.stats.changed}});
      await refreshRules();
      const ns=mergeNumStyles(settings,L.numStyles);if(ns&&setSettings)setSettings(ns.patch);
      setMsg(`נשמר בזיכרון: ${s.added} טעויות חדשות, ${s.confirmed} תיקונים חיזקו טעויות מוכרות.`+(ns?' '+ns.msg:''));
      setRes(null);setRaw('');setFin('');setRawName('');setFinName('');
    }catch(e){setMsg('לא נשמר: '+e.message);}
    setBusy(false);
  }
  const toggle=k=>setPick(p=>{const n=new Set(p);n.has(k)?n.delete(k):n.add(k);return n;});

  return (
    <div className="wrap one" style={{maxWidth:1100}}>
      <div className="card">
        <h2>למידה מעבודה שכבר הסתיימה</h2>
        <p className="hint">מעלים את מה שתוכנת התמלול הוציאה, ואת קובץ הוורד הסופי שנמסר ללקוח. המערכת מיישרת את שני הנוסחים מילה מול מילה, ומחלצת כל מקום שבו החלפת מילה. מספרים, תאריכים ופיסוק לא נלמדים כאן, כי הכללים הקבועים כבר מטפלים בהם.</p>
        <div className="fields">
          <div>
            <label>הפלט הגולמי של תוכנת התמלול</label>
            <textarea style={{minHeight:160}} value={raw} onChange={e=>{setRaw(e.target.value);setRes(null);}} placeholder="הדבקה, או פתיחת קובץ"/>
            <div className="row"><label className="btn btn-ghost btn-sm">פתיחת קובץ<input type="file" accept=".txt,.docx" hidden onChange={load(setRaw,setRawName)}/></label><span className="cnt">{rawName}</span></div>
          </div>
          <div>
            <label>הנוסח הסופי שלך</label>
            <textarea style={{minHeight:160}} value={fin} onChange={e=>{setFin(e.target.value);setRes(null);}} placeholder="פתיחת קובץ הוורד הסופי, או הדבקה"/>
            <div className="row"><label className="btn btn-ghost btn-sm">פתיחת קובץ<input type="file" accept=".txt,.docx" hidden onChange={load(setFin,setFinName)}/></label><span className="cnt">{finName}</span></div>
          </div>
        </div>
        <button className="btn btn-run" style={{marginTop:14}} onClick={compare}>השוואה ולמידה</button>
        {msg&&<div className="learnmsg">{msg}</div>}
      </div>

      {res&&<div className="card">
        <h2>מה נמצא</h2>
        <div className="stats">
          <div className="stat"><b>{res.L.stats.baseWords.toLocaleString('he-IL')}</b><span>מילים בפלט</span></div>
          <div className="stat"><b>{res.L.stats.changed.toLocaleString('he-IL')}</b><span>מילים ששונו</span></div>
          <div className="stat"><b>{res.fresh.length}</b><span>טעויות חדשות</span></div>
          <div className="stat"><b>{res.confirmed}</b><span>אישורים לטעויות מוכרות</span></div>
        </div>
        {res.L.stats.changed>res.L.stats.baseWords*0.5&&<p className="err">יותר ממחצית המילים שונו. ייתכן שהקבצים לא שייכים לאותה הקלטה, או שהנוסח הסופי ערוך מאוד. כדאי לבדוק לפני שמירה.</p>}
        {res.fresh.length?<>
          <p className="hint">מה שמסומן יישמר. תיקון חד-פעמי של מילה שנשארה כמו שהיא פעמים רבות לא מסומן מראש, כי סביר שזה תיקון לפי הקשר ולא טעות קבועה. אפשר לתקן את עמודת "נכון".</p>
          <div className="row" style={{marginBottom:8}}>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPick(new Set(res.fresh.map(c=>ruleKey(c.wrong,c.right))))}>לסמן הכול</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPick(new Set())}>לבטל הכול</button>
          </div>
          <table className="memtable"><thead><tr><th></th><th>התוכנה כתבה</th><th>נכון</th><th>פעמים</th><th>נשאר</th><th>דוגמה</th></tr></thead>
            <tbody>{res.fresh.map(c=>{const k=ruleKey(c.wrong,c.right);return (
              <tr key={k}>
                <td><input type="checkbox" checked={pick.has(k)} onChange={()=>toggle(k)}/></td>
                <td className="w">{c.wrong}</td>
                <td><input type="text" value={edits[k]!=null?edits[k]:c.right} onChange={e=>setEdits(x=>({...x,[k]:e.target.value}))}/></td>
                <td className="cnt">{c.count}</td>
                <td className="cnt">{res.L.kept[k]||0}</td>
                <td className="ex">{c.examples[0]}{(()=>{const top=Object.entries(c.ctx||{}).filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1])[0];return top?<><br/>חוזר {ctxLabel(top[0])} ({top[1]})</>:null;})()}</td>
              </tr>);})}</tbody></table>
        </>:<p className="empty">לא נמצאו טעויות חדשות.</p>}
        <button className="btn btn-primary" style={{marginTop:12}} onClick={save} disabled={busy}>{busy?'שומרת...':'שמירה בזיכרון'}</button>
      </div>}
    </div>
  );
}
