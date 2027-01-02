'use client';
import {useState,useRef,useEffect} from 'react';
import {runPipeline,analyzeSpeakers,parseLines,escHtml,isForeignGlitch} from '../lib/engine.js';
import {makeLearnFn,learnFromPair,contentOfLines,confidence,ctxLabel,withJobs} from '../lib/learn.js';
import {markTexts} from '../lib/prefix.js';
import {isWord,isOk,loadDict} from '../lib/hebDict.js';
import {saveLearning,saveJob} from '../lib/db.js';
import {buildDocx} from '../lib/docx.js';
import {buildDocxFromTemplate} from '../lib/template.js';
import {readTextFile,triggerDL,OPTIONS} from '../lib/files.js';
import {linesToHtml,withCodes,finalContentOf} from '../lib/doc.js';
import {isOverlapNoteText} from '../lib/speakerV2/overlapFormat.js';
import {autoCorrectAtCaret,isTrigger,useAutocorrect} from '../lib/autocorrect.js';
import {folderOf,orderOf,baseName,rememberLists,foldersOf,missingClientJob} from '../lib/folders.js';
import {listTemplates,templateIdFor} from '../lib/templates.js';
import {exportWord} from '../lib/export.js';
import FieldsForm,{useTemplateFields} from './FieldsForm.js';
import {varsFor,inheritedVars} from '../lib/fields.js';
import {fullNamesFor} from '../lib/names.js';
import {followCaretWindow} from '../lib/typewriter.js';
import {fmtTime,dateFromName,timeFromName,isoToHeb} from '../lib/doc.js';
import {convertText,numStylesOf,mergeNumStyles} from '../lib/numbers.js';
import {typingBeforeKey,typingAfterWord,numbersOnLeave,typingOf,prePassOf} from '../lib/typing.js';
import {rangeNote} from '../lib/range.js';

// דובר בלי שם: מספור נפרד לכל מין, לפי סדר ההופעה
function autoLabels(rows){
  let m=0,f=0;
  return rows.map(r=>({...r,label:r.name.trim()||(r.gender==='f'?'דוברת '+(++f):'דובר '+(++m))}));
}

const autoDate=m=>{const d=dateFromName(m.audioName||m.fName||'');return d?isoToHeb(d):'';};
export default function FixTab({rules,settings,setSettings,refreshRules,work=null,onSaveWork=null}){
  const [raw,setRaw]=useState('');
  useEffect(()=>{loadDict();},[]);
  const [rows,setRows]=useState([]);
  const [meta,setMeta]=useState({fName:'',fDate:'',fLen:'',fYear:'',fOrder:''});
  const [report,setReport]=useState(null);
  const [foreign,setForeign]=useState([]);
  const [shown,setShown]=useState(false);
  const [nav,setNav]=useState({cur:-1,count:0,info:null});
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  const pv=useRef(null);
  const run=useRef(null);   // {baselineContent, rulesById, learnedFrom}
  const undoStack=useRef([]);
  const [canUndo,setCanUndo]=useState(false);
  const opts=settings.opts||{};
  const on=id=>opts[id]!==false;

  const labeled=autoLabels(rows);
  const ac=useAutocorrect();

  /* ---------- עבודה פתוחה: טעינה ושמירה אוטומטית ---------- */
  const saveT=useRef(null);
  const metaRef=useRef(meta);metaRef.current=meta;
  const fnEdited=useRef(false);
  // דף הייצוא: של העבודה, אחרת של התיקייה, אחרת ברירת המחדל
  const [tpls,setTpls]=useState([]);
  useEffect(()=>{listTemplates().then(setTpls).catch(()=>setTpls([]));},[]);
  const [tplOwn,setTplOwn]=useState(()=>(work&&work.meta&&work.meta.template)||'');
  const tplId=tplOwn||templateIdFor(settings,work?{...work,meta:{...(work.meta||{}),template:undefined}}:null);
  const workR=useRef(work);workR.current=work;
  const fLine=(settings.player&&settings.player.focusLine!=null)?+settings.player.focusLine||0:40;
  const tplFields=useTemplateFields(settings,tplId);
  const [looseVars,setLooseVars]=useState({});   // בלי עבודה פתוחה
  const fFolder=work?folderOf(settings,work):null;
  function saveVars(v){if(work&&onSaveWork){onSaveWork({meta:{...((workR.current&&workR.current.meta)||{}),vars:v}}).catch(()=>{});const r=setSettings&&rememberLists(settings,(work.meta||{}).folder,v,tplFields);if(r)setSettings(r);}else setLooseVars(v);}
  function chooseTpl(v){setTplOwn(v);if(work&&onSaveWork)onSaveWork({meta:{...(work.meta||{}),template:v||undefined}}).catch(()=>{});}
  const flushWork=()=>{
    clearTimeout(saveT.current);saveT.current=null;
    if(!work||!onSaveWork||!pv.current)return;
    const m=metaRef.current;
    const html=pv.current.innerHTML.replace(/ cur"/g,'"').replace(/ class="cur"/g,'');
    onSaveWork({html,meta:{...((workR.current&&workR.current.meta)||work.meta||{}),fName:m.fName,fNameEdited:fnEdited.current||(work.meta||{}).fNameEdited,fDate:m.fDate,fLen:m.fLen||(work.meta||{}).fLen,fYear:m.fYear,fOrder:m.fOrder}}).catch(e=>setMsg('השמירה נכשלה: '+e.message));
  };
  // לקוח ומספר עבודה לעבודה קיימת (גם כשנפתחה מדף הלוגו או בלי תיקייה)
  const saveClientJob=patch=>{if(!work||!onSaveWork)return;onSaveWork({meta:{...((workR.current&&workR.current.meta)||work.meta||{}),...patch}}).catch(e=>setMsg('השמירה נכשלה: '+e.message));};
  useEffect(()=>{const h=()=>{if(work){flushWork();setMsg('נשמר.');}};window.addEventListener('timlul-save',h);return()=>window.removeEventListener('timlul-save',h);});
  const schedWork=()=>{if(!work)return;clearTimeout(saveT.current);saveT.current=setTimeout(flushWork,1500);};
  useEffect(()=>{
    if(!work)return;
    const m=work.meta||{};
    setRaw(work.raw||'');
    setRows((m.mapping||[]).map(r=>({orig:r.orig,name:r.name||'',suggested:false,why:'',gender:r.gender||'',count:r.count||0,gWhy:''})));
    setMeta({fName:(m.fNameEdited&&m.fName)||baseName(m.audioName)||m.fName||work.name||'',fDate:m.fDate||autoDate(m),fLen:m.fLen||(m.duration?fmtTime(m.duration,true):''),fYear:m.fYear||'',fOrder:m.fOrder||''});
    setReport(m.report||null);setForeign((m.foreign||[]).filter(f=>isForeignGlitch(f.token||"")));
    pv.current.innerHTML=work.html||'';
    run.current={baselineContent:work.baseline||'',rulesById:new Map(rules.map(r=>[r.id,r])),learnedFrom:work.learned_from||null};
    setShown(!!work.html);updateNav(-1);
    const ob=new MutationObserver(schedWork);
    ob.observe(pv.current,{childList:true,subtree:true,characterData:true});
    return ()=>{ob.disconnect();if(saveT.current)flushWork();};
    // eslint-disable-next-line
  },[]);
  useEffect(()=>{schedWork();/* eslint-disable-next-line */},[meta]);

  function detect(text=raw,silent){
    if(!text.trim()){if(!silent)alert('קודם צריך להדביק טקסט.');return [];}
    const {info,order}=analyzeSpeakers(parseLines(text));
    const r=order.map(n=>{const t=info[n];return {orig:n,name:t.name||'',suggested:!!t.name,why:t.nameWhy||'',gender:t.gender||'',count:t.count,
      gWhy:(t.m||t.f)?`סימנים: ${t.f} לנקבה, ${t.m} לזכר`:''};});
    setRows(r);return r;
  }
  const setRow=(i,patch)=>setRows(rs=>rs.map((r,j)=>j===i?{...r,...patch}:r));

  async function onRawFile(e){
    const f=e.target.files[0];e.target.value='';if(!f)return;
    const t=await readTextFile(f);setRaw(t);
    if(!meta.fName)setMeta(m=>({...m,fName:f.name.replace(/\.[^.]+$/,'')}));
    detect(t,true);
  }

  /* ---------- היסטוריה ---------- */
  function snapshot(){
    if(!pv.current)return;
    undoStack.current.push({html:pv.current.innerHTML,foreign});
    if(undoStack.current.length>30)undoStack.current.shift();
    setCanUndo(true);
  }
  function undo(){
    const h=undoStack.current.pop();if(!h)return;
    pv.current.innerHTML=h.html;setForeign(h.foreign);
    setCanUndo(undoStack.current.length>0);updateNav(-1);
  }

  /* ---------- הרצה ---------- */
  function runFix(){
    if(!raw.trim()){alert('אין טקסט לתיקון.');return;}
    if(work&&work.html&&!confirm('הרצה מחדש בונה את התמליל מחדש מהפלט הגולמי. העריכות שעשית במסך העבודה יימחקו. להמשיך?'))return;
    if(shown)snapshot();
    const lab=autoLabels(rows.length?rows:detect(raw,true));
    const speakerMap={},genderMap={};
    lab.forEach(r=>{speakerMap[r.orig]=r.label;genderMap[r.label]=r.gender;});
    const learned=rules.filter(r=>r.source!=='manual');
    const th=withJobs({autoConf:settings.autoConf,autoMin:settings.autoMin,flagConf:settings.flagConf},settings);
    const pre=prePassOf(settings);
    const raw2=pre?convertText(raw,pre):raw;
    const res=runPipeline(raw2,{verbatim:true,
      opts,params:settings.params,year:meta.fYear,kwText:settings.kw,speakerMap,genderMap,
      alwaysRules:rules.filter(r=>r.source==='manual'&&r.mode!=='off').map(r=>({find:r.wrong,replace:r.right,word:r.word})),
      learnFn:on('optLearn')?makeLearnFn(learned,th,{contextV2:true,isWord,isOk,okCtx:settings.okCtx}):null
    });
    run.current={baselineContent:contentOfLines(res.baseline),rulesById:new Map(rules.map(r=>[r.id,r])),learnedFrom:null};
    setReport(res.report);setForeign(res.foreign);setMsg('');
    // שומרים על הקודים והצבעים של הדוברים בעבודה
    const sp=work?[...(work.speakers||[])]:[];
    lab.forEach(r=>{if(!sp.some(x=>x.name===r.label))sp.push({name:r.label,gender:r.gender});});
    const speakers=withCodes(sp);
    pv.current.innerHTML=linesToHtml(res.lines,speakers);
    setShown(true);updateNav(-1);
    if(work&&onSaveWork){
      clearTimeout(saveT.current);saveT.current=null;
      onSaveWork({raw,baseline:run.current.baselineContent,html:pv.current.innerHTML,speakers,learned_from:null,
        meta:{...(work.meta||{}),mapping:lab.map(({orig,name,gender,count})=>({orig,name,gender,count})),report:res.report,foreign:res.foreign}})
        .catch(e=>setMsg('השמירה נכשלה: '+e.message));
    }
  }

  /* ---------- ניווט בין סימונים ---------- */
  const marks=()=>pv.current?[...pv.current.querySelectorAll('mark')]:[];
  function updateNav(cur){
    const ms=marks();
    ms.forEach((m,i)=>m.classList.toggle('cur',i===cur));
    let info=null;
    const m=ms[cur];
    if(m&&m.dataset.id&&run.current){
      const r=run.current.rulesById.get(m.dataset.id);
      if(r){const c=m.dataset.ctx;info={auto:m.classList.contains('lrn-a'),r,ctx:c||'',cs:c&&r.contexts?r.contexts[c]:null,...(()=>{const t=markTexts(m.textContent,r.wrong,r.right,m.classList.contains('lrn-a'));return {rw:t.wrong,rr:t.right};})()};}
    }
    setNav({cur,count:ms.length,info});
  }
  function markNav(dir){
    const ms=marks();if(!ms.length){updateNav(-1);return;}
    const cur=nav.cur<0?(dir>0?0:ms.length-1):(nav.cur+dir+ms.length)%ms.length;
    updateNav(cur);ms[cur].scrollIntoView({block:'center',behavior:'smooth'});
  }
  function unwrapCurrent(newText){
    const ms=marks();if(nav.cur<0||!ms[nav.cur]){markNav(1);return;}
    snapshot();
    const m=ms[nav.cur];
    m.replaceWith(document.createTextNode(newText!=null?newText:m.textContent));
    pv.current.normalize();
    const left=marks().length;
    if(!left){updateNav(-1);return;}
    const cur=nav.cur>=left?0:nav.cur;
    updateNav(cur);marks()[cur].scrollIntoView({block:'center',behavior:'smooth'});
  }

  /* ---------- שיבושי שפה ---------- */
  function applyForeign(){
    const todo=foreign.map(f=>[f,(f.fix!=null?f.fix:f.sugg||'').trim()]).filter(([,v])=>v);
    if(!todo.length){alert('אין תיקונים להחלה.');return;}
    snapshot();
    const ps=[...pv.current.querySelectorAll('p')];
    todo.forEach(([f,v])=>{
      const scope=(ps[f.line]&&ps[f.line].textContent.includes(f.token))?ps[f.line]:pv.current;
      const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
      const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
      nodes.forEach(n=>{
        let i;
        while((i=n.data.indexOf(f.token))>=0){
          const after=n.splitText(i);after.data=after.data.slice(f.token.length);
          const mk=document.createElement('mark');mk.textContent=v;
          n.parentNode.insertBefore(mk,after);n=after;
        }
      });
    });
    setForeign([]);updateNav(-1);
  }

  /* ---------- פלט ---------- */
  const fixTm=(p,t)=>p.querySelector('span.tm')?t.replace(/[ \u00a0]{2,}/g,' ').replace(/[ \u00a0]+$/,''):t;
  function previewParas(){
    const out=[];
    pv.current.querySelectorAll('p').forEach(p=>{
      const b=p.querySelector('b.sp');
      if(b){
        const name=b.textContent.replace(/:$/,'');
        out.push({speaker:name,text:fixTm(p,p.textContent.slice(b.textContent.length).replace(/^[\s ]+/,''))});
      }else out.push({speaker:null,text:fixTm(p,p.textContent),tag:p.classList.contains('tagline')||isOverlapNoteText(p.textContent,settings.params),h:p.classList.contains('h1')?1:p.classList.contains('h2')?2:p.classList.contains('h3')?3:0});
    });
    return out;
  }
  const plainText=()=>previewParas().map(p=>p.speaker?p.speaker+':\t'+p.text:p.text).join('\n');

  /* ---------- למידה מהעריכות שלך ---------- */
  // בפעם הראשונה: מול מה שהמערכת הפיקה לפני הכללים הנלמדים.
  // אם המשכת לערוך אחרי זה: רק השינויים החדשים, בלי לספור פעמיים.
  async function learnNow(silent){
    if(!run.current||busy)return;
    const finalContent=finalContentOf(previewParas(),settings);
    const incremental=run.current.learnedFrom!=null;
    const base=incremental?run.current.learnedFrom:run.current.baselineContent;
    if(incremental&&base===finalContent){if(!silent)setMsg('אין עריכות חדשות מאז הלמידה האחרונה.');return;}
    setBusy(true);
    try{
      const L=learnFromPair(base,finalContent,rules,numStylesOf(settings).after);
      const ns=mergeNumStyles(settings,L.numStyles);if(ns&&setSettings)setSettings(ns.patch);
      if(incremental){const k2={};L.candidates.forEach(c=>{const k=c.wrong+'\u0001'+c.right;if(L.kept[k])k2[k]=L.kept[k];});L.kept=k2;}
      const s=await saveLearning(rules,L,'edit');
      await saveJob({name:meta.fName||null,kind:'edit',raw:incremental?null:raw,baseline:base,final:plainText(),
        summary:{...s,changed:L.stats.changed,incremental}});
      run.current.learnedFrom=finalContent;
      if(work&&onSaveWork){clearTimeout(saveT.current);saveT.current=null;
        await onSaveWork({learned_from:finalContent,status:'done',meta:{...((workR.current&&workR.current.meta)||{}),doneAt:new Date().toISOString(),lastLearn:{at:new Date().toISOString(),msg:`נשמר בזיכרון: ${s.added} טעויות חדשות נלמדו, ${s.confirmed} תיקונים חיזקו טעויות מוכרות.`}},html:pv.current.innerHTML.replace(/ cur"/g,'"').replace(/ class="cur"/g,'')});}
      await refreshRules();
      setMsg(`נשמר בזיכרון: ${s.added} טעויות חדשות נלמדו, ${s.confirmed} תיקונים חיזקו טעויות מוכרות.`+(ns?' '+ns.msg:''));
    }catch(e){setMsg('הלמידה לא נשמרה: '+e.message);}
    setBusy(false);
  }

  async function copyOut(){
    try{await navigator.clipboard.writeText(plainText());}catch(e){
      const ta=document.createElement('textarea');ta.value=plainText();document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
    }
    setMsg('הועתק ללוח.');learnNow(true);
  }
  function downloadTxt(){
    triggerDL(new Blob(['﻿'+plainText()],{type:'text/plain;charset=utf-8'}),(meta.fName||'תמליל-מתוקן')+'.txt');
    learnNow(true);
  }
  async function downloadDocx(){
    const warn=await exportWord({settings,paras:previewParas(),templateId:tplId,
      info:{recTime:work?((work.meta||{}).recTime||timeFromName((work.meta||{}).audioName||(work.meta||{}).fName||'')||''):'',fName:meta.fName.trim(),fDate:meta.fDate.trim(),fLen:meta.fLen.trim(),order:orderOf(settings,work,(meta.fOrder||'').trim()).trim(),workName:work?work.name:'',folderId:work&&work.meta&&work.meta.folder||'',rangeNote:work?rangeNote(work.meta):'',vars:work?varsFor(settings,workR.current):looseVars,fullNames:work?fullNamesFor(settings,workR.current,workR.current.speakers):null}});
    if(warn)setMsg(warn);
    learnNow(true);
  }

  function clearAll(){
    if(!confirm('לנקות את הטקסט, הדוברים והתוצאה? (הזיכרון וההגדרות נשמרים)'))return;
    setRaw('');setRows([]);setReport(null);setForeign([]);setShown(false);setMsg('');
    setMeta({fName:'',fDate:'',fLen:'',fYear:'',fOrder:''});
    if(pv.current)pv.current.innerHTML='';
    run.current=null;undoStack.current=[];setCanUndo(false);setNav({cur:-1,count:0,info:null});
  }

  useEffect(()=>{if(shown)updateNav(nav.cur);/* eslint-disable-next-line */},[rules]);

  const learnedStats=(()=>{
    const learned=rules.filter(r=>r.source!=='manual');
    return learned.length;
  })();

  return (
    <div className="wrap">
      <div className="col">
        <div className="card">
          <h2><span className="step">1</span> הדבקת הפלט הגולמי</h2>
          <textarea id="rawInput" value={raw} onChange={e=>setRaw(e.target.value)}
            placeholder={'הדביקו כאן את הפלט מתוכנת התמלול, למשל:\nSpeaker 1: (0:00) : טקסט...\nSpeaker 2: (0:15) : טקסט...'}/>
          <div className="row">
            <button className="btn btn-primary" onClick={()=>detect()}>זיהוי דוברים</button>
            <label className="btn btn-ghost">פתיחת קובץ (TXT / Word)<input type="file" accept=".txt,.docx" hidden onChange={onRawFile}/></label>
            {!work&&<button className="btn btn-ghost" onClick={clearAll}>ניקוי הכול</button>}
          </div>
        </div>

        <div className="card">
          <h2><span className="step">2</span> מיפוי דוברים</h2>
          <p className="hint">שמות שזוהו מתוך השיחה מסומנים בירוק, ואפשר לתקן אותם. דובר בלי שם יקבל "דובר 1", "דוברת 1" וכן הלאה, מספור נפרד לכל מין.</p>
          <table><thead><tr><th>זוהה בפלט</th><th>שם לתמליל</th><th>מין</th><th>שורות</th></tr></thead>
            <tbody>
              {!rows.length&&<tr><td colSpan={4} className="empty">הדביקו טקסט ולחצו על "זיהוי דוברים"</td></tr>}
              {rows.map((r,i)=>(
                <tr key={r.orig}>
                  <td style={{whiteSpace:'nowrap'}}>{r.orig}</td>
                  <td><input type="text" className={r.suggested?'suggested':''} value={r.name} placeholder={r.name?'':labeled[i].label}
                    onChange={e=>setRow(i,{name:e.target.value,suggested:false})}/>
                    {r.suggested&&r.why&&<small className="sp-ev">{r.why}</small>}</td>
                  <td><select value={r.gender} title={r.gWhy} onChange={e=>setRow(i,{gender:e.target.value})}>
                    <option value="">לא ידוע</option><option value="m">דובר</option><option value="f">דוברת</option></select></td>
                  <td className="cnt">{r.count}</td>
                </tr>))}
            </tbody></table>
        </div>

        <div className="card">
          <h2>פרטי התמליל (לא חובה)</h2>
          <p className="hint">ייכללו בכותרת קובץ ה־Word. שנת ההקלטה משמשת לתאריכים שנאמרו בלי שנה.</p>
          <div className="fields">
            <div><label>דף הייצוא</label><select value={tplOwn} onChange={e=>chooseTpl(e.target.value)}>
              <option value="">{(()=>{const d=templateIdFor(settings,work?{...work,meta:{...(work.meta||{}),template:undefined}}:null);const t=tpls.find(x=>x.id===d);
                return 'רגיל: '+(t?t.name:(d==='plain'||!d)&&!settings.template?'עיצוב פשוט':'דף לוגו');})()}</option>
              {tpls.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}<option value="plain">עיצוב פשוט, בלי דף</option></select></div>
            {work&&<div><label>לקוח (תיקייה) *</label><select value={(work.meta||{}).folder||''} onChange={e=>saveClientJob({folder:e.target.value||undefined})}>
              <option value="">בחרי לקוח...</option>{foldersOf(settings).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
            {work&&<div><label>מספר עבודה *</label><input type="text" key={work.id+':job'} defaultValue={(work.meta||{}).jobNo||''} placeholder="למשל 4512"
              onBlur={e=>{const v=e.target.value.trim();if(v!==((work.meta||{}).jobNo||''))saveClientJob({jobNo:v||undefined});}}/>
              {missingClientJob((work.meta||{}).folder,(work.meta||{}).jobNo)&&<small className="hint" style={{display:'block',color:'#b45309'}}>{missingClientJob((work.meta||{}).folder,(work.meta||{}).jobNo)}</small>}</div>}
            {[['fName','שם הקובץ'],['fOrder','מספר הזמנה'],['fDate','תאריך ההקלטה'],['fLen','אורך ההקלטה'],['fYear','שנת ההקלטה (לתאריכים)']].map(([k,l])=>{
              const fo=k==='fOrder'&&folderOf(settings,work);
              if(fo&&fo.order)return <div key={k}><label>{l} (מהתיקייה "{fo.name}")</label><input type="text" value={fo.order} disabled/></div>;
              return <div key={k}><label>{l}</label><input type="text" value={meta[k]||''} placeholder={k==='fYear'?String(new Date().getFullYear()):''}
                onChange={e=>{if(k==='fName')fnEdited.current=true;setMeta(m=>({...m,[k]:e.target.value}));}}/></div>;})}
          </div>
          {tplFields.length>0&&<><h3 style={{margin:'14px 0 2px',fontSize:15}}>שדות של דף הייצוא</h3>
            <p className="hint">המערכת מצאה את השדות האלה בדף. מה שממלאים כאן נשמר לעבודה הזו.{fFolder?' שדה ריק נלקח מהתיקייה.':''}</p>
            <FieldsForm fields={tplFields} own={work?(work.meta||{}).vars:looseVars} inherited={inheritedVars(fFolder,tplFields)} from={fFolder?'התיקייה':''} dateDefault={meta.fDate} onCommit={saveVars}/></>}
        </div>
      </div>

      <div className="col">
        <div className="card">
          <h2><span className="step">3</span> הרצה</h2>
          <p className="hint">האפשרויות נקבעות בלשונית "הגדרות". {learnedStats?`המערכת מכירה כרגע ${learnedStats} טעויות של תוכנות תמלול.`:'המערכת עוד לא למדה טעויות. היא תתחיל ללמוד מהעריכה הראשונה שלך.'}</p>
          <div className="chips" style={{marginBottom:10}}>
            {OPTIONS.filter(([id])=>!on(id)).map(([id,l])=><span key={id} className="chip" style={{opacity:.7}}>כבוי: {l}</span>)}
          </div>
          <button className="btn btn-run" onClick={runFix}>הרצת התיקון</button>
        </div>

        {report&&<div className="card" style={{display:'block',border:'2px dashed var(--primary)',background:'#f5f8fb'}}>
          <h3 style={{fontFamily:"'Frank Ruhl Libre',serif",color:'var(--primary-dark)',fontSize:'1rem',marginBottom:8}}>דו"ח תיקונים</h3>
          <div className="chips">
            {Object.keys(report).length?Object.entries(report).map(([k,v])=><span key={k} className="chip"><b>{v}</b> {k}</span>)
              :<span className="chip">לא נמצא מה לתקן</span>}
          </div>
        </div>}

        {foreign.length>0&&<div className="card">
          <h2>שיבושי שפה לבדיקה</h2>
          <p className="hint">בירוק הצעת תיקון לפי תעתיק האותיות. אפשר לתקן, למחוק כדי להשאיר את המילה, או לסמן [לא ברור]. מה שתתקני כאן נלמד יחד עם שאר העריכות.</p>
          {foreign.map((f,i)=>{
            const v=f.fix!=null?f.fix:(f.sugg||'');
            return (<div key={i} className="foreign-item">
              <span className="tok">{f.token}</span>
              <span className="ctx">…{f.ctx}…</span>
              <input type="text" className={f.fix==null&&f.sugg?'sugg':''} value={v} placeholder="תיקון"
                style={{width:130,border:'1px solid var(--line)',borderRadius:6,padding:'5px 8px',fontFamily:'Heebo'}}
                onChange={e=>setForeign(fs=>fs.map((x,j)=>j===i?{...x,fix:e.target.value}:x))}/>
              <button className="btn btn-ghost btn-sm" onClick={()=>setForeign(fs=>fs.map((x,j)=>j===i?{...x,fix:'[לא ברור]'}:x))}>[לא ברור]</button>
            </div>);})}
          <div className="row"><button className="btn btn-primary btn-sm" onClick={applyForeign}>החלת התיקונים</button></div>
        </div>}

        <div className="card">
          <h2>התמליל המתוקן</h2>
          <p className="hint">אפשר לערוך ישירות. כל מה שתתקני כאן המערכת לומדת כשתורידי את הקובץ או תלחצי "סיום ולמידה". הסימונים לא נשמרים בקובץ הסופי.</p>
          {shown&&<div className="navbar" style={{display:'flex'}}>
            <button className="btn btn-ghost btn-sm" onClick={()=>markNav(-1)}>‹ הקודם</button>
            <span className="count">{nav.count?(nav.cur>=0?`סימון ${nav.cur+1} מתוך ${nav.count}`:`${nav.count} סימונים לבדיקה`):'אין סימונים פתוחים ✓'}</span>
            <button className="btn btn-ghost btn-sm" onClick={()=>markNav(1)}>הבא ›</button>
            <button className="btn btn-ok btn-sm" onClick={()=>unwrapCurrent()}>✓ תקין, להסיר סימון</button>
            <span className="legend">
              <span style={{background:'var(--amber-bg)',color:'var(--amber)'}}>צהוב</span> תיקון קבוע{'  '}
              <span className="lg-a">ירוק</span> תיקון שנלמד{'  '}
              <span className="lg-f">סגול</span> חשוד שנלמד{'  '}
              <span style={{background:'var(--red-bg)',color:'var(--red)'}}>אדום</span> מילה רגישה
            </span>
            {nav.info&&<div className="markinfo">
              {nav.info.auto
                ?<>תוקן אוטומטית: <b>{nav.info.r.wrong}</b> ← <b>{nav.info.r.right}</b></>
                :<>חשוד: התוכנה כותבת לפעמים <b>{nav.info.r.wrong}</b> במקום <b>{nav.info.r.right}</b></>}
              {nav.info.ctx
                ?<span className="ex">(בהקשר: {ctxLabel(nav.info.ctx)}{nav.info.cs&&nav.info.cs.mode==='always'?', כלל ידני':nav.info.cs?`, תיקנת ${nav.info.cs.fixed||0}, השארת ${nav.info.cs.kept||0}`:''})</span>
                :<span className="ex">(תיקנת {nav.info.r.fixed} פעמים, השארת {nav.info.r.kept}, ביטחון {Math.round(confidence(nav.info.r)*100)}%)</span>}
              {nav.info.auto
                ?<button className="btn btn-danger btn-sm" onClick={()=>unwrapCurrent(nav.info.rw)}>↶ להחזיר ל"{nav.info.r.wrong}"</button>
                :<button className="btn btn-primary btn-sm" onClick={()=>unwrapCurrent(nav.info.rr)}>להחליף ב"{nav.info.r.right}"</button>}
            </div>}
          </div>}
          <div id="preview" ref={pv}
            onKeyUp={e=>{if(/^(Enter|Backspace|Arrow(Up|Down)|Page(Up|Down))$/.test(e.key))followCaretWindow(pv.current,fLine);}} onMouseDown={e=>numbersOnLeave(e,typingOf(settings))} onInput={()=>{followCaretWindow(pv.current,fLine);clearTimeout(window.__idleNum);window.__idleNum=setTimeout(()=>{const s=getSelection();if(pv.current&&s.rangeCount&&s.isCollapsed&&pv.current.contains(s.anchorNode))numbersOnLeave({type:'idle'},typingOf(settings));},2500);}} onKeyDown={e=>{const tr=typingOf(settings);if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey)numbersOnLeave(e,tr);if(typingBeforeKey(e,tr))return;if(isTrigger(e)){if(settings.autocorrectOn!==false)autoCorrectAtCaret(ac.map);typingAfterWord(e,tr);}}} contentEditable suppressContentEditableWarning spellCheck={false} style={{display:shown?'block':'none'}}/>
          {shown&&<div className="toolbar" style={{display:'flex'}}>
            <button className="btn btn-primary" onClick={copyOut}>העתקה</button>
            <button className="btn btn-ghost" onClick={downloadTxt}>הורדה כ־TXT</button>
            <button className="btn btn-ghost" onClick={downloadDocx}>הורדה כ־Word</button>
            <button className="btn btn-ok" onClick={()=>learnNow(false)} disabled={busy}>{busy?'לומדת...':'סיום ולמידה'}</button>
            <button className="btn btn-ghost" onClick={undo} disabled={!canUndo}>↶ ביטול פעולה אחרונה</button>
          </div>}
          {msg&&<div className="learnmsg">{msg}</div>}
        </div>
      </div>
    </div>
  );
}
