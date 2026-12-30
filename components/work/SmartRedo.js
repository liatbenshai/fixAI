'use client';
// זיהוי דוברים מחדש בעבודה קיימת: ממלאים (או מתקנים) את הדוברים והתפקידים, ו-Claude עובר על כל הפסקאות.
// לא משנה כלום עד שלוחצים "החלה על התמליל", ואחרי ההחלה אפשר לבטל בכרטיס הדוברים.
import {folderLabel} from '../../lib/folders.js';
import {useMemo,useState} from 'react';
import {ConvContext,RecorderSheetInput} from '../SpeakerExtras.js';
import {runSmartLines} from '../../lib/smartSpeakers.js';
import {habitsForPrompt} from '../../lib/speakerLearn.js';
import {fixesForPrompt} from '../../lib/speakerFixes.js';
import {ROLE_SUGGEST,genderOfRole,ordWord} from '../../lib/speakerHints.js';
import {genderOfDesc} from '../../lib/convTemplates.js';
import {parseFull,shortOf} from '../../lib/names.js';

const GENERIC=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
// התפקיד של אדם: מהשדה, או מתוך השם המלא בישיבה ("עו"ד יוסי כהן, ב"כ התובע")
export const roleOfC=c=>(c.role||'').trim()||((parseFull((c.full||'').trim())||{}).role||'').trim();
// השם שיופיע בתמליל
export function tnameOf(c,useRole,meeting){
  if((c.label||'').trim())return c.label.trim();
  if(useRole&&roleOfC(c))return roleOfC(c);
  if(meeting&&(c.full||'').trim())return shortOf(c.full.trim())||c.name.trim();
  return c.name.trim();
}

// הרשימה ההתחלתית: מה שמולא בעבודה ובתיקייה, ואחריהם הדוברים שבתמליל ושעוד לא ברשימה
export function defaultPeople(work,folder,speakers,meeting){
  const out=[],seen=new Set();
  const gone=new Set(((work.meta&&work.meta.dropped)||[]));
  const add=c=>{const n=(c.name||'').trim();if(!n||GENERIC.test(n)||seen.has(n)||gone.has(n)||(c.full&&gone.has(c.full)))return;seen.add(n);out.push({name:n,full:c.full||'',role:c.role||'',desc:c.desc||'',label:c.label||'',gender:c.gender||'',order:c.order||''});};
  ((work.meta&&work.meta.client)||[]).forEach(add);
  speakers.forEach(s=>{if(!out.some(o=>o.label===s.name||tnameOf(o,false,meeting)===s.name))add({name:s.name,full:s.full,gender:s.gender});});
  return out;
}
// הדוברים כפי ש-applySmart במסך העבודה מצפה להם
export function peopleForApply(res,named,useRole,meeting){
  return res.people.map((p,i)=>{const src=named[i]||p;return {...p,tname:tnameOf(src,useRole,meeting),fullText:(src.full||'').trim()||(useRole&&roleOfC(src)?src.name.trim()+', '+roleOfC(src):'')};});
}
// מספר האדם שנבחר ידנית בכל פסקה (לפי הדובר שמוצג בה)
export function manualPins(lines,named,useRole,meeting){
  const pins={},unmatched=new Set();
  lines.forEach((l,k)=>{if(!l.man&&!l.ver)return;
    const i=named.findIndex(p=>[tnameOf(p,useRole,meeting),p.name.trim(),(p.label||'').trim()].includes(l.speaker));
    if(i>=0)pins[k]=i;else unmatched.add(l.speaker);});
  return {pins,unmatched:[...unmatched]};
}

export default function SmartRedo({work,settings,folder,speakers,kind,getLines,onApply,onSavePeople,onClose}){
  const meeting=kind==='meeting';
  // הרשימה ההתחלתית: מה שמולא בעבודה ובתיקייה, ואחריהם הדוברים שבתמליל ושעוד לא ברשימה
  const [people,setPeople]=useState(()=>defaultPeople(work,folder,speakers,meeting));
  const [useRole,setUseRole]=useState(!!(folder&&folder.roleLabels));
  const [ctx,setCtx]=useState(()=>({type:(work.meta&&work.meta.ctx&&work.meta.ctx.type)||(folder&&folder.ctxType)||'',notes:(work.meta&&work.meta.ctx&&work.meta.ctx.notes)||''}));
  const [sheet,setSheet]=useState(null);
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');
  const [res,setRes]=useState(null);const [showAll,setShowAll]=useState(false);
  const setP=(i,patch)=>setPeople(ps=>ps.map((p,j)=>j===i?{...p,...patch}:p));
  const named=people.filter(p=>p.name.trim());

  async function run(){
    setErr('');
    try{
      const lines=getLines();
      const habits=folder&&folder.habits?habitsForPrompt(folder.habits,named.map(p=>p.name.trim())):[];
      // תיקונים ידניים מהריצה הקודמת נשארים קבועים, והזיהוי מופץ ממנם לשאר התמליל
      const mp=manualPins(lines,named,useRole,meeting);const pins=mp.pins;const unmatched=new Set(mp.unmatched);
      if(res)res.assign.forEach((a,k)=>{if(a.mine&&a.p>=0)pins[k]=a.p;});
      lines.forEach((l,k)=>{if(l.ver&&!(k in pins))unmatched.add(l.speaker);});
      const nPins=Object.keys(pins).length;
      if(unmatched.size)setErr('תיקנת ידנית פסקאות ל: '+[...unmatched].join(', ')+'. השם לא ברשימת המשתתפים כאן, אז התיקון לא נחשב כעוגן. מוסיפים אותו לרשימה ומריצים שוב.');
      const r=await runSmartLines({pins,lines,client:named.map(p=>({...p,label:tnameOf(p,useRole,meeting)!==p.name?tnameOf(p,useRole,meeting):''})),ctx,sheet,habits,fixes:fixesForPrompt(settings.spFixes,named.map(p=>p.name.trim())),folder:folderLabel(folder),
        onStep:(d,t)=>setBusy(t>1?`מזהה... חלק ${Math.min(d+1,t)} מתוך ${t}`:'מזהה...')});
      r.pinned=nPins;setRes(r);
    }catch(x){setErr(x.message);}
    setBusy('');
  }
  function apply(){
    const ppl=peopleForApply(res,named,useRole,meeting);
    onApply(res.assign,ppl);
    onSavePeople(named,ctx,useRole);
    onClose();
  }
  const review=useMemo(()=>{
    if(!res)return [];
    const maj={};res.assign.forEach(a=>{if(a.p<0)return;const m=maj[a.from]||(maj[a.from]={});m[a.p]=(m[a.p]||0)+1;});
    const top=Object.fromEntries(Object.entries(maj).map(([l,m])=>[l,+Object.entries(m).sort((x,y)=>y[1]-x[1])[0][0]]));
    return res.assign.map((a,k)=>({...a,k,changed:a.p>=0&&top[a.from]!==a.p})).filter(a=>showAll||a.mine||!a.sure||a.mixed||a.changed||a.p<0);
  },[res,showAll]);
  const fmt=s=>s==null||isNaN(s)?'':Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  const setA=(k,p)=>setRes(r=>({...r,assign:r.assign.map((a,i)=>i===k&&!a.ver?{...a,p:+p,sure:true,why:'שינית ידנית',mine:true}:a)}));
  const nMine=res?res.assign.filter(a=>a.mine&&a.p>=0).length:0;
  const cnt=res?{total:res.assign.length,unsure:res.assign.filter(a=>a.p>=0&&!a.sure).length,unknown:res.assign.filter(a=>a.p<0).length,mixed:res.assign.filter(a=>a.mixed).length}:null;

  return (
    <div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}>
      <div className="ws-modal" style={{width:'min(860px,96vw)'}}>
        <button className="ws-modal-x" onClick={onClose} disabled={!!busy}>✕</button>
        <h3>זיהוי דוברים מחדש</h3>
        <p className="hint" style={{marginTop:0}}>ממלאים את מי שמשתתף בהקלטה ואת התפקיד שלו, ו-Claude עובר על כל פסקה ומחליט מי אמר אותה. הטקסט עצמו לא משתנה, רק הדובר של כל פסקה. שום דבר לא משתנה עד שלוחצים "החלה", ואחר כך אפשר לבטל בכרטיס הדוברים.</p>
        <label className="hint" style={{display:'block',margin:'0 0 6px'}}><input type="checkbox" checked={useRole} onChange={e=>setUseRole(e.target.checked)}/> בתמליל יופיע התפקיד ולא השם (למשל התובע, ב"כ התובע, השופט א')</label>
        <table className="sptable" style={{width:'100%'}}><thead><tr><th>שם</th><th>תפקיד או קשר</th><th>תיאור</th><th>בתמליל יופיע</th><th>מין</th><th>סדר</th><th/></tr></thead><tbody>
          {people.map((p,i)=>(
            <tr key={i}>
              <td><input type="text" value={meeting?(p.full||p.name):p.name} placeholder={meeting?'שם מלא, למשל עו"ד יוסי כהן':'שם'}
                onChange={e=>{const v=e.target.value;if(meeting){const f=parseFull(v);setP(i,{full:v,name:f?[f.first,f.last].filter(Boolean).join(' ')||v:v});}else setP(i,{name:v});}}/></td>
              <td><input type="text" list="roleSuggest2" value={p.role||(meeting?roleOfC(p):'')} placeholder="למשל התובע, אבא"
                onChange={e=>{const g=genderOfRole(e.target.value);setP(i,{role:e.target.value,...(g&&!p.gender?{gender:g}:{})});}}/></td>
              <td><input type="text" value={p.desc||''} placeholder="למשל מתגרש משלומית" onChange={e=>{const g=genderOfDesc(e.target.value);setP(i,{desc:e.target.value,...(g&&!p.gender?{gender:g}:{})});}}/></td>
              <td><input type="text" value={p.label||''} placeholder={p.name.trim()?tnameOf({...p,label:''},useRole,meeting):''} onChange={e=>setP(i,{label:e.target.value})}/></td>
              <td><select value={p.gender||''} onChange={e=>setP(i,{gender:e.target.value})}><option value="">?</option><option value="m">גבר</option><option value="f">אישה</option></select></td>
              <td><select value={p.order||''} onChange={e=>setP(i,{order:e.target.value})}><option value="">-</option>{people.map((x,k)=><option key={k} value={k+1}>{ordWord(k+1,p.gender)}</option>)}</select></td>
              <td><button className="btn btn-ghost btn-sm" onClick={()=>setPeople(ps=>ps.filter((x,j)=>j!==i))}>✕</button></td>
            </tr>))}
        </tbody></table>
        <datalist id="roleSuggest2">{ROLE_SUGGEST.map(r=><option key={r} value={r}/>)}</datalist>
        <button className="btn btn-ghost btn-sm" onClick={()=>setPeople(ps=>[...ps,{name:'',role:'',label:'',gender:'',order:''}])}>+ משתתף</button>
        <ConvContext ctx={ctx} setCtx={setCtx} onAddRoles={t=>setPeople(ps=>[...ps,...t.roles.filter(r=>!ps.some(x=>(x.role||'')===r.role)).map(r=>({name:'',role:r.role,desc:r.desc,label:'',gender:genderOfRole(r.role),order:''}))])}/>
        <RecorderSheetInput sheet={sheet} setSheet={setSheet} client={named}
          onPeople={list=>setPeople(ps=>{const cur=ps.filter(p=>p.name.trim());return [...cur,...list.filter(n=>!cur.some(p=>p.name.trim()===n||(p.full||'').includes(n))).map(n=>({name:n,full:'',role:'',label:'',gender:'',order:''}))];})}/>
        <div className="row" style={{marginTop:10}}>
          <button className="btn btn-primary" onClick={run} disabled={!!busy||named.length<2}>{busy||(res?(nMine?`הרצה מחדש לפי ${nMine} תיקונים שלי`:'זיהוי מחדש'):'זיהוי (Claude)')}</button>
          {res&&<button className="btn btn-run" onClick={apply}>החלה על התמליל</button>}
        </div>
        {err&&<p className="err">{err}</p>}
        {res&&<div style={{marginTop:8}}>
          <p className="hint" style={{margin:0}}>זוהו {cnt.total-cnt.unknown} מתוך {cnt.total} פסקאות. {cnt.unsure} לא בטוחות{cnt.mixed?', '+cnt.mixed+' עם שני דוברים':''}{res.pinned?' · '+res.pinned+' תיקונים ידניים שלך נשמרו כעוגנים':' · לא נמצאו תיקונים ידניים שלך להישען עליהם (תיקונים במסך העבודה נספרים כשהדובר ברשימה כאן)'}{res.anchors?' · '+res.anchors+' עוגנים מדף המקליט':''}{res.cost?' · עלות כ-'+res.cost.toFixed(2)+' ₪':''}. אפשר לתקן פסקה ולהריץ מחדש: התיקונים שלך נשארים קבועים והמערכת מפיצה אותם לשאר התמליל לפי פנייה בשם, שאלה ותשובה והחלפת דוברים. אחרי ההחלה, פסקאות לא בטוחות יסומנו בתמליל בפס צהוב.</p>
          <label className="hint" style={{display:'block',margin:'4px 0'}}><input type="checkbox" checked={showAll} onChange={e=>setShowAll(e.target.checked)}/> להציג את כל הפסקאות</label>
          <div style={{maxHeight:320,overflow:'auto'}}><table><thead><tr><th>זמן</th><th>מה נאמר</th><th>מי</th></tr></thead><tbody>
            {review.map(a=>(<tr key={a.k}>
              <td style={{whiteSpace:'nowrap'}}>{fmt(a.t)}<small className="cnt" style={{display:'block'}}>היה: {a.from}</small></td>
              <td className="ex" style={{maxWidth:300}}>{a.text.slice(0,120)}{a.text.length>120?'...':''}</td>
              <td><select value={a.p} disabled={!!a.ver} title={a.ver?'דובר מאומת. להסרת האימות: כרטיס הדוברים ⋯':''} onChange={e=>setA(a.k,e.target.value)}><option value={-1}>בלי שינוי ({a.from})</option>
                {res.people.map((p,i)=><option key={i} value={i}>{tnameOf(named[i]||p,useRole,meeting)}</option>)}</select>
                <small className="sp-ev">{a.ver?'✔ דובר מאומת, לא משתנה. ':''}{a.anchor?'דף המקליט: '+a.anchor+'. ':''}{a.mixed?'נראה שמדברים כאן שניים. ':''}{!a.sure&&!a.mine?'לא בטוח. ':''}{a.why}</small></td></tr>))}
            {!review.length&&<tr><td colSpan={3} className="hint">אין פסקאות שצריך לבדוק.</td></tr>}
          </tbody></table></div>
        </div>}
      </div>
    </div>
  );
}
