'use client';
// תוספות לזיהוי דוברים במסך "עבודה חדשה": סוג השיחה ורמזים, דף מקליט, וזיהוי חכם עם Claude
import {pagesFromFiles} from '../lib/recPages.js';
import {folderLabel} from '../lib/folders.js';
import {useMemo,useState} from 'react';
import {CONV_TYPES} from '../lib/speakerHints.js';
import {TEMPLATES,templateOf} from '../lib/convTemplates.js';
import {readRecorderXlsx} from '../lib/recorderSheet.js';
import {runSmart,applyToRaw,rowsForPeople,peopleOf} from '../lib/smartSpeakers.js';
import {habitsForPrompt} from '../lib/speakerLearn.js';
import {fixesForPrompt} from '../lib/speakerFixes.js';

/* ---------- סוג השיחה ורמזים חופשיים ---------- */
export function ConvContext({ctx,setCtx,onAddRoles}){
  const tpl=TEMPLATES.find(t=>t.id===ctx.template)||templateOf(ctx.type);
  return (
    <div style={{marginTop:10}}>
      <div className="fields">
        <div><label>סוג השיחה</label>
          <input type="text" list="convTypes" value={ctx.type||''} placeholder="למשל ישיבת מועצה, שימוע, גישור, שיחה בין הורה לילד"
            onChange={e=>setCtx({...ctx,type:e.target.value})}/>
          <datalist id="convTypes">{CONV_TYPES.map(t=><option key={t} value={t}/>)}</datalist></div>
        <div><label>תבנית שיחה</label>
          <select value={ctx.template||(tpl?tpl.id:'')} onChange={e=>setCtx({...ctx,template:e.target.value})} title="התבנית מסבירה ל-Claude איך השיחה בנויה ומציעה תפקידים. היא לא קובעת שמות">
            <option value="">ללא תבנית</option>{TEMPLATES.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></div>
      </div>
      {tpl&&onAddRoles&&<div className="row" style={{marginTop:6}}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={()=>onAddRoles(tpl)}
          title="מוסיף שורות עם תפקיד ותיאור. ממלאים רק את השם. שם נקבע רק לפי ראיה בטקסט, לא לפי התבנית">הוספת תפקידים מהתבנית: {tpl.roles.map(r=>r.role).join(', ')}</button></div>}
      <label style={{display:'block',marginTop:6}}>עוד רמזים לזיהוי (לא חובה)</label>
      <textarea rows={2} style={{width:'100%',minHeight:0}} value={ctx.notes||''} onChange={e=>setCtx({...ctx,notes:e.target.value})}
        placeholder={'למשל: הילד בן 8 ומדבר מעט. העו"ד של האישה מדברת הרבה. ההקלטה מתחילה באמצע הדיון.'}/>
    </div>
  );
}

/* ---------- דף מקליט: אקסל לפי התבנית, או צילום של דף בכתב יד ---------- */
async function shrink(file,MAX=2000,Q=0.85){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=url;});
    const k=Math.min(1,MAX/Math.max(img.width,img.height));
    const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return {media:'image/jpeg',data:c.toDataURL('image/jpeg',Q).split(',')[1]};
  }finally{URL.revokeObjectURL(url);}
}
const b64=file=>new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=bad;r.readAsDataURL(file);});
export function RecorderSheetInput({sheet,setSheet,client,onPeople}){
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');
  async function onFiles(e){
    const files=Array.from(e.target.files||[]);e.target.value='';if(!files.length)return;
    setErr('');
    try{
      if(files.some(f=>/\.xlsx$/i.test(f.name))){
        setBusy('קוראת את האקסל...');
        const s=await readRecorderXlsx(files.find(f=>/\.xlsx$/i.test(f.name)));
        if(!s.rows.length)throw new Error('לא נמצאו שורות בגיליון "מי דיבר".');
        setSheet({...s,source:'xlsx'});
      }else{
        setBusy('Claude קורא את הדף בכתב יד... (עד דקה)');
        // PDF מומר לעמודים (תמונות) בדפדפן, ותמונות מוקטנות עד שהבקשה נכנסת במגבלת השרת (כ-4.5MB)
        const pages=(await pagesFromFiles(files)).slice(0,12);
        if(!pages.length)throw new Error('לא הצלחתי לקרוא עמודים מהקבצים. אפשר לנסות צילום או PDF אחר.');
        let images=[],size=1e9;
        for(const [mx,q] of [[2000,0.85],[1500,0.75],[1100,0.65],[800,0.6]]){
          images=[];for(const pg of pages)images.push(await shrink(new File([pg.blob],pg.name||'page',{type:pg.blob.type||'image/jpeg'}),mx,q));
          size=images.reduce((s,x)=>s+x.data.length,0);if(size<3.6e6)break;
        }
        const res=await fetch('/api/speakers',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({mode:'sheetImage',images,pdfs:[],people:peopleOf(client,null)})});
        let j={};try{j=await res.json();}catch(x){}
        if(!res.ok)throw new Error(j.error||(res.status===413?'הקובץ גדול מדי לשליחה ('+pages.length+' עמודים). כדאי לצרף פחות עמודים בכל פעם.':'שגיאה בשרת ('+res.status+')'));
        const seats=j.seats||[];
        const byNum=Object.fromEntries(seats.map(x=>[String(x.num).trim(),x.name]));
        const rows=(j.rows||[]).map(r=>({...r,name:r.name||byNum[String(r.num||'').trim()]||''})).filter(r=>r.name||r.words);
        setSheet({agenda:(j.agenda||[]).map(x=>String(x).trim()).filter(Boolean),start:j.start||'',timeKind:j.timeKind||'',seats,people:seats.filter(x=>!x.absent).map(x=>({name:x.name,role:'',addr:'',num:String(x.num??'')})),rows,source:'image',files:files.filter(f=>!/\.xlsx$/i.test(f.name))});
      }
    }catch(x){setErr(x.message);}
    setBusy('');
  }
  return (
    <div style={{marginTop:10}}>
      <label style={{display:'block'}}>דף מקליט (לא חובה)</label>
      <div className="row" style={{marginTop:4}}>
        <label className="btn btn-ghost btn-sm">{sheet?'החלפת הדף':'צירוף דף מקליט (אקסל או צילום)'}
          <input type="file" accept=".xlsx,image/*,application/pdf,.pdf" multiple hidden onChange={onFiles}/></label>
        {sheet&&<button className="btn btn-ghost btn-sm" onClick={()=>setSheet(null)}>הסרה</button>}
        {busy&&<span className="hint" style={{margin:0}}>{busy}</span>}
      </div>
      {sheet&&<p className="hint" style={{margin:'4px 0 0'}}>נקלטו {sheet.rows.length} שורות{sheet.start?' · ההקלטה התחילה ב-'+sheet.start:''}
        {sheet.source==='image'?' · נקרא מתמונה, כדאי להציץ':''}. הדף ישמש בזיהוי החכם (שלב 4).</p>}
      {sheet&&sheet.seats&&sheet.seats.length>0&&<p className="hint" style={{margin:'4px 0 0'}}>במפת המושבים: {sheet.seats.filter(x=>!x.absent).length} נוכחים{sheet.seats.some(x=>x.absent)?', חסרים: '+sheet.seats.filter(x=>x.absent).map(x=>x.name).join(', '):''}.
        {onPeople&&<button className="lnk" style={{marginRight:6}} onClick={()=>onPeople(sheet.seats.filter(x=>!x.absent).map(x=>x.name))}>להוסיף את הנוכחים לרשימת הדוברים</button>}</p>}
      {sheet&&sheet.source==='image'&&<details style={{marginTop:4}}><summary className="hint" style={{margin:0,cursor:'pointer'}}>מה נקרא מהדף</summary>
        <div style={{maxHeight:220,overflow:'auto',fontSize:13}}>{sheet.rows.map((r,i)=><div key={i} style={r.sure===false?{color:'#a06a00'}:null}>{r.num?<span>({r.num}) </span>:null}{r.name}: {r.words}{r.sure===false?' (?)':''}{r.time?<b> · {r.time}</b>:null}</div>)}</div></details>}
      {err&&<p className="err">{err}</p>}
    </div>
  );
}

/* ---------- זיהוי חכם עם Claude, ובדיקה של מה שהשתנה ---------- */
export function SmartPanel({raw,client,ctx,sheet,folder,spFixes,onApply,onUndo}){
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');
  const [res,setRes]=useState(null);   // {assign, people, ...}
  const [orig,setOrig]=useState(null); // הפלט לפני הזיהוי
  const [showAll,setShowAll]=useState(false);
  const habits=folder&&folder.habits?habitsForPrompt(folder.habits,(client||[]).map(p=>(p.name||'').trim()).filter(Boolean)):[];
  async function go(){
    setErr('');
    try{
      const src=orig??raw;
      const r=await runSmart({raw:src,client,ctx,sheet,habits,fixes:fixesForPrompt(spFixes,(client||[]).map(p=>(p.name||'').trim()).filter(Boolean)),folder:folderLabel(folder),
        onStep:(d,t)=>setBusy(t>1?`מזהה... חלק ${Math.min(d+1,t)} מתוך ${t}`:'מזהה...')});
      setOrig(src);setRes(r);apply(src,r);
    }catch(x){setErr(x.message);}
    setBusy('');
  }
  function apply(src,r){onApply(applyToRaw(src,r.assign,r.people),rowsForPeople(r.people),summaryOf(r));}
  function setP(k,p){
    const r={...res,assign:res.assign.map((a,i)=>i===k?{...a,p:+p,sure:true,why:'שינית ידנית',mine:true}:a)};
    setRes(r);apply(orig,r);
  }
  function undo(){onUndo(orig);setRes(null);setOrig(null);}
  // מה שכדאי לבדוק: לא בטוח, שני דוברים בפסקה, או שונה ממה שהתוכנה סימנה
  const review=useMemo(()=>{
    if(!res)return [];
    const maj={};
    res.assign.forEach(a=>{if(a.p<0)return;const m=maj[a.from]||(maj[a.from]={});m[a.p]=(m[a.p]||0)+1;});
    const top=Object.fromEntries(Object.entries(maj).map(([l,m])=>[l,+Object.entries(m).sort((x,y)=>y[1]-x[1])[0][0]]));
    return res.assign.map((a,k)=>({...a,k,changed:a.p>=0&&top[a.from]!==a.p})).filter(a=>showAll||a.mine||!a.sure||a.mixed||a.changed||a.p<0);
  },[res,showAll]);
  const st=res?summaryOf(res):null;
  const fmt=s=>s==null?'':Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  return (
    <div style={{marginBottom:10}}>
      <div className="row" style={{marginTop:0}}>
        <button className="btn btn-primary" onClick={go} disabled={!!busy||!raw.trim()}
          title="Claude קורא את כל התמליל עם הדוברים, התפקידים, סוג השיחה ודף המקליט, ומחליט מי אמר כל פסקה">
          {busy||(res?'זיהוי מחדש':'זיהוי דוברים חכם (Claude)')}</button>
        {res&&<button className="btn btn-ghost btn-sm" onClick={undo}>ביטול הזיהוי</button>}
      </div>
      {!res&&!busy&&<p className="hint" style={{margin:'4px 0 0'}}>עובר על כל פסקה בנפרד, ומשייך רק כשיש ראיה בטקסט (פנייה בשם, תפקיד, דף מקליט, סדר שסימנת). בלי ראיה הפסקה נשארת בלי שם. עלות משוערת: כשקל לשעת הקלטה.</p>}
      {err&&<p className="err">{err}</p>}
      {st&&<div style={{marginTop:6}}>
        <p className="hint" style={{margin:0}}>זוהו {st.total-st.unknown} מתוך {st.total} פסקאות. {st.changed} שונו לעומת התוכנה, {st.unsure} לא בטוחות{st.mixed?', '+st.mixed+' עם שני דוברים':''}{st.anchors?' · '+st.anchors+' עוגנים מדף המקליט':''}{st.cost?' · עלות כ-'+st.cost.toFixed(2)+' ₪':''}.</p>
        <label className="hint" style={{display:'block',margin:'4px 0'}}><input type="checkbox" checked={showAll} onChange={e=>setShowAll(e.target.checked)}/> להציג את כל הפסקאות</label>
        <div style={{maxHeight:360,overflow:'auto',border:'1px solid var(--line,#ddd)',borderRadius:8}}>
          <table><thead><tr><th>זמן</th><th>מה נאמר</th><th>מי</th></tr></thead><tbody>
            {review.map(a=>(
              <tr key={a.k}>
                <td style={{whiteSpace:'nowrap'}}>{fmt(a.t)}<small className="cnt" style={{display:'block'}}>{a.from}</small></td>
                <td className="ex" style={{maxWidth:260}}>{a.text.slice(0,110)}{a.text.length>110?'...':''}</td>
                <td><select value={a.p} onChange={e=>setP(a.k,e.target.value)} style={{width:'100%'}}>
                    <option value={-1}>לא ידוע (נשאר {a.from})</option>
                    {res.people.map((p,i)=><option key={i} value={i}>{p.name}</option>)}</select>
                  <small className="sp-ev">{a.anchor?'דף המקליט: '+a.anchor+'. ':''}{a.mixed?'נראה שמדברים כאן שניים. ':''}{!a.sure&&!a.mine?'לא בטוח. ':''}{a.why}</small></td>
              </tr>))}
            {!review.length&&<tr><td colSpan={3} className="hint">אין פסקאות שצריך לבדוק.</td></tr>}
          </tbody></table></div>
      </div>}
    </div>
  );
}
function summaryOf(r){
  const maj={};
  r.assign.forEach(a=>{if(a.p<0)return;const m=maj[a.from]||(maj[a.from]={});m[a.p]=(m[a.p]||0)+1;});
  const top=Object.fromEntries(Object.entries(maj).map(([l,m])=>[l,+Object.entries(m).sort((x,y)=>y[1]-x[1])[0][0]]));
  return {at:new Date().toISOString(),total:r.assign.length,unknown:r.assign.filter(a=>a.p<0).length,
    unsure:r.assign.filter(a=>a.p>=0&&!a.sure).length,mixed:r.assign.filter(a=>a.mixed).length,
    changed:r.assign.filter(a=>a.p>=0&&top[a.from]!==a.p).length,anchors:r.anchors||0,cost:r.cost||0,
    // לבדיקה במסך העבודה: פסקאות לא בטוחות או עם שני דוברים
    check:r.assign.filter(a=>(a.p>=0&&!a.sure)||a.mixed).slice(0,200).map(a=>({t:a.t,who:a.p>=0?r.people[a.p].name:a.from,mixed:a.mixed,why:a.why}))};
}
