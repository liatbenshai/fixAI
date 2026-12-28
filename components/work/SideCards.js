'use client';
import LearnedList from '../LearnedList.js';
// הכרטיסים שבצד מסך העבודה. רק תצוגה: הפעולות עצמן נשארות במסך העבודה ומגיעות כאן כ-props.
import {useState,useEffect,useRef} from 'react';
import {fmtTime} from '../../lib/doc.js';
import {confidence,ctxLabel} from '../../lib/learn.js';


/* כרטיס שנפתח ונסגר בלחיצה על הכותרת. ברירת מחדל סגור; הבחירה נשמרת במחשב */
function useFold(id,def=false){
  const [open,setOpen]=useState(def);
  useEffect(()=>{try{const v=localStorage.getItem('fixai.fold.'+id);if(v!=null)setOpen(v==='1');}catch(e){}},[id]);
  const toggle=()=>setOpen(o=>{const n=!o;try{localStorage.setItem('fixai.fold.'+id,n?'1':'0');}catch(e){}return n;});
  return [open,toggle];
}
function FoldCard({id,title,note,def=false,children}){
  const [open,toggle]=useFold(id,def);
  return (
    <div className="side-card fold">
      <h3 className="fold-h"><button className="lnk fold-b" onClick={toggle} aria-expanded={open}>{open?'▾':'◂'} {title}</button>{note!=null&&<span className="fold-n">{note}</span>}</h3>
      {open&&children}
    </div>
  );
}
function FoldBox({id,title,children}){
  const [open,toggle]=useFold(id,false);
  return (<div className="fold-box"><button className="btn btn-ghost btn-sm" onClick={toggle} aria-expanded={open}>{open?'▾':'◂'} {title}</button>{open&&<div style={{marginTop:6}}>{children}</div>}</div>);
}
/* הסברים: מוסתרים עד שלוחצים על ? */
function Help({children}){
  const [open,setOpen]=useState(false);
  return (<span className="help"><button className="lnk help-b" onClick={()=>setOpen(o=>!o)} title="הסברים" aria-expanded={open}>?</button>{open&&<div className="help-t">{children}</div>}</span>);
}

/* דוברים: החלפה גורפת, סוג התמלול, טבלת הדוברים. act = הפעולות של מסך העבודה */
export function SpeakersCard({numOf=()=>'',speakers,kind,setKind,counts,verCounts={},unsureCounts={},roster,canUndoSp,act}){
  const [swA,setSwA]=useState('');const [swB,setSwB]=useState('');
  // ברירת מחדל: כל דובר בשורה אחת (קוד, שם, מספר פסקאות). חץ ליד השם פותח את הפרטים שלו,
  // ומתג "הצג פרטים" פותח את כולם. ההעדפה נשמרת במחשב
  const [spOpenSet,setSpOpenSet]=useState(()=>new Set());
  const [showAll,setShowAll]=useState(false);
  useEffect(()=>{try{setShowAll(localStorage.getItem('fixai.spDetails')==='1');}catch(e){}},[]);
  const toggleAll=()=>setShowAll(v=>{const n=!v;try{localStorage.setItem('fixai.spDetails',n?'1':'0');}catch(e){}return n;});
  const spOpen=s=>showAll||spOpenSet.has(s.name);
  const toggleSp=(n,on)=>setSpOpenSet(x=>{const y=new Set(x);if(on)y.add(n);else y.delete(n);return y;});
  // דובר חדש נפתח מיד, כדי שיהיה אפשר לכתוב לו שם
  const prevLen=useRef(speakers.length);
  useEffect(()=>{if(speakers.length>prevLen.current){const l=speakers[speakers.length-1];if(l)setSpOpenSet(x=>new Set(x).add(l.name));}prevLen.current=speakers.length;},[speakers.length]);
  return (
          <div className="side-card">
            <h3>דוברים <button className="lnk" style={{fontWeight:400,fontSize:12,marginInlineStart:8}} onClick={toggleAll} title="פותח או סוגר את הפרטים של כל הדוברים (מין, שם מלא)">{showAll?'הסתר פרטים ▴':'הצג פרטים ▾'}</button> <Help><p className="tip"><b>דובר מאומת ✔:</b> כשאת בטוחה מי מדבר (למשל מזהה את הקול), בתפריט ⋯ של הדובר בוחרים "אימות" אחרי שסימנת פסקאות. פסקה מאומתת מסומנת בקו ירוק בצד, המערכת לא משנה אותה בשום זיהוי או החלה, והיא משמשת כעוגן שממנו מתעדכנות שאר הפסקאות. הסרה: ⋯ של הדובר, או "הסרת כל האימותים".</p><p className="tip"><b>דובר לא בטוח / מאומת:</b> בתוך התמליל. סמן בפסקה (או כמה פסקאות) ו-<b>F6</b> = לא בטוח ?, <b>Shift+F6</b> = מאומת ✔, שוב = ביטול. או קליק ימני על שם הדובר. כאן ב-⋯ משנים או מאשרים את כל הלא-בטוחים בבת אחת.</p><p className="tip"><b>דגימת קול:</b> ▶ ליד כל דובר משמיע משפט מייצג שלו בלי להזיז את ההקלטה (Ctrl+Shift+1..9 לפי סדר הדוברים. Ctrl+Shift+0 עובר לדובר הבא, גם מעל תשעה. ▶ שוב עוצר). הדגימה נבחרת רק מפסקה שהדובר שלה ודאי (תיקון ידני עדיף, פסקה מסומנת לבדיקה לא נבחרת), ואפשר להחליף אותה ב-⋯. <b>F10:</b> תיקון דובר לאחור.</p><p className="tip"><b>F9 בתוך התמליל:</b> נותנים שם לדובר של הפסקה שבה הסמן עומד, בלי לעצור את ההקלטה. כל דובר מוצג בשורה אחת. לחיצה על השם (או על "הצג פרטים" למעלה) פותחת את הפרטים, ושינוי השם משנה אותו בכל התמליל. ב-⋯ אפשר להחליף בין שני דוברים, לאחד דובר לתוך אחר, או לתת דובר לכל הפסקאות שסימנת בעכבר. לשינוי האות של דובר: לוחצים על האות ומקלידים אחרת. להחלפת דובר בפסקה אחת: מקלידים את האות ואז Tab. בתחילת פסקה זה מחליף את הדובר שלה, ובאמצע פסקה זה פותח פסקה חדשה לדובר הזה.</p></Help></h3>
            <div className="kindrow"><span>סוג התמלול:</span>
              <select value={kind} onChange={e=>setKind(e.target.value)}><option value="conv">שיחה רגילה</option><option value="meeting">ישיבה</option></select></div>
            <table className="sptable"><thead><tr><th>קוד</th><th>שם</th><th></th></tr></thead><tbody>
              {speakers.map((s,i)=>([
                <tr key={i}>
                  <td><input className="code" style={{color:s.color}} value={s.code||''} maxLength={2} title={'מקלידים '+(s.code||'')+' ואז Tab בתמליל. לשינוי: לוחצים כאן ומקלידים אות אחרת'}
                    onFocus={e=>e.target.select()} onChange={e=>act.setCode(i,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'||e.key==='Escape')e.target.blur();}}/></td>
                  <td>{!spOpen(s)?<button className="sp-nm" style={{color:s.color}} title={(s.full?s.full+'. ':'')+'לחיצה לפתיחת הפרטים'} onClick={()=>toggleSp(s.name,true)}>{numOf(s)&&<span className="sp-num" title="מספר הדובר בדפי המקליט">{numOf(s)}</span>}{s.name} ▾</button>:<>
                    {numOf(s)&&<span className="sp-num" style={{color:s.color}} title="מספר הדובר בדפי המקליט">{numOf(s)}</span>}
                    <input type="text" key={s.name} defaultValue={s.name} style={{color:s.color}} list="clientNames" title="שינוי השם משנה אותו בכל הפסקאות"
                      onBlur={e=>act.renameSpeaker(i,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}if(e.key==='Escape'){e.target.value=s.name;e.target.blur();}}}/>
                    <select value={s.gender||''} onChange={e=>act.setGender(i,e.target.value)}><option value="">זכר/נקבה?</option><option value="m">זכר</option><option value="f">נקבה</option></select>
                    {!showAll&&<button className="lnk sp-close" onClick={()=>toggleSp(s.name,false)}>סגירה ▴</button>}</>}</td>
                  <td className="cnt">{act.samples&&<button className={'sp-play'+(act.samples.playing===s.name?' on':'')} onMouseDown={e=>e.preventDefault()} onClick={()=>act.samples.play(i)}
                    title={s.sample?`השמעת דגימת קול של ${s.name} (Ctrl+Shift+${i+1}). ההקלטה הראשית נשארת במקום. שוב לעצירה.${(s.sample.q===1?' הפסקה קצרה, אז הדגימה קצרה.':s.sample.q===0?' דובר כללי של התוכנה (לא מזוהה בשם).':'')+(s.sample.m?'':' נבחרה אוטומטית מפסקה שלא סומנה לבדיקה.')}`:'עוד אין דגימה לדובר הזה. לחיצה תסביר למה'}>{act.samples.playing===s.name?'■':'▶'}{i<9&&<sup>{i+1}</sup>}</button>}{act.samples&&<select className="spact samp-set" value="" onChange={e=>{act.spAction(i,e.target.value);e.target.value='';}} title="קביעת דגימת קול חדשה לדובר הזה. תמיד אפשרי, גם אם יש לו פסקאות לא בטוחות, ומשפיע רק על הדגימה (הפסקה שבחרת מסומנת כמאומתת)">
                      <option value="">🎙</option>
                      <option value="samp:caret">דגימה: הפסקה שהסמן בה (מסמן אותה מאומתת)</option>
                      <option value="samp:now">דגימה: ממקום ההשמעה עכשיו</option>
                      {(s.sample&&!s.sample.m)||(s.sample&&s.sample.pin)?<option value="samp:auto">דגימה: בחירה אוטומטית מחדש</option>:null}
                    </select>}({counts[s.name]||0}){unsureCounts[s.name]>0&&<span className="sp-unsure" title={'פסקאות של '+s.name+' שסומנו כלא בטוח. ב-⋯ אפשר לשנות או לאשר את כולן'}> ?{unsureCounts[s.name]}</span>}{verCounts[s.name]>0&&<span className="sp-ver" title={'פסקאות של '+s.name+' שסומנו כדובר מאומת (ודאי). המערכת לא משנה אותן'}> ✔{verCounts[s.name]}</span>}
                    <select className="spact" value="" onChange={e=>act.spAction(i,e.target.value)} title="החלפה או איחוד עם דובר אחר">
                      <option value="">⋯</option>
                      <option value="sel">{s.name} לפסקאות המסומנות בתמליל</option>
                      <option value="ver">✔ אימות: {s.name} הוא הדובר בפסקאות המסומנות (או בפסקה של הסמן)</option>
                      {verCounts[s.name]>0&&<option value="unver:sel">הסרת אימות מהפסקאות המסומנות (או מהפסקה של הסמן)</option>}
                      {verCounts[s.name]>0&&<option value="unver:sp">הסרת אימות מכל הפסקאות של {s.name} ({verCounts[s.name]})</option>}
                      <option value="uns">? לא בטוח: {s.name} אולי הדובר בפסקאות המסומנות (או בפסקה של הסמן)</option>
                      {unsureCounts[s.name]>0&&<option value="uns:go">קפיצה לפסקה הלא בטוחה הבאה של {s.name}</option>}
                      {unsureCounts[s.name]>0&&<option value="uns:ok">✔ אישור כל הלא-בטוחים של {s.name} ({unsureCounts[s.name]}) כמאומתים</option>}
                      {unsureCounts[s.name]>0&&speakers.map((o,j)=>j!==i&&<option key={'u'+j} value={'uns:to:'+j}>שינוי כל הלא-בטוחים של {s.name} ל{o.name}</option>)}
                      {unsureCounts[s.name]>0&&<option value="uns:sel">הסרת "לא בטוח" מהפסקאות המסומנות (הדובר נשאר)</option>}
                      {unsureCounts[s.name]>0&&<option value="uns:clear">הסרת "לא בטוח" מכל הפסקאות של {s.name} (הדובר נשאר)</option>}
                      {speakers.map((o,j)=>j!==i&&<option key={'s'+j} value={'swap:'+j}>החלפה עם {o.name}</option>)}
                      {speakers.map((o,j)=>j!==i&&<option key={'m'+j} value={'merge:'+j}>איחוד לתוך {o.name}</option>)}
                      {!counts[s.name]&&<option value="del">מחיקת הדובר</option>}
                    </select></td>
                </tr>,
                spOpen(s)&&<tr key={'f'+i} className="fullrow"><td/><td colSpan={2}>
                  <label className="hint" style={{display:'block',margin:'0 0 4px'}}>מספר בדפי המקליט: <input type="text" className="sp-numin" key={'num'+s.name+(s.num||'')} defaultValue={s.num||numOf(s)} inputMode="numeric" maxLength={3}
                    title="המספר שהמקליט רשם ליד הדובר הזה. מוצג ליד השם בכל מקום" onBlur={e=>act.setNum&&act.setNum(i,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}}}/></label>
                  {kind!=='meeting'&&<small className="hint" style={{display:'block',margin:'0 0 2px'}}>בשורת "דוברים" בראש התמליל:</small>}
                  <input type="text" key={'full'+s.name+(s.full||'')} defaultValue={s.full||''} placeholder={kind==='meeting'?'שם מלא ותפקיד, למשל עו"ד יוסי כהן, יו"ר':s.name+' (אפשר לכתוב שם אחר)'}
                    title={kind==='meeting'?'':'כך יופיע הדובר בשורת "דוברים" בראש התמליל. בתוך התמליל השם לא משתנה'}
                    onBlur={e=>act.setFull(i,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}}}/></td></tr>]))}
            </tbody></table>
            {canUndoSp&&<div className="sp-undo"><button className="btn btn-primary btn-sm" onClick={act.undoSp}>↶ ביטול: {canUndoSp}</button></div>}
            <button className="btn btn-ghost btn-sm" onClick={act.addSpeaker}>+ דובר</button>{' '}
            {act.openRec&&<><button className="btn btn-run btn-sm" onMouseDown={e=>e.preventDefault()} onClick={act.openRec} title="פותח על המסך את דפי המקליט המקוריים, עם סימון המקום שבו את נמצאת">📄 דפי מקליט</button>{' '}</>}
            <button className="btn btn-ghost btn-sm" onClick={()=>act.checkGender(speakers)} title="מסמן מקומות כמו &quot;אני יודע&quot; אצל דוברת">בדיקת זכר/נקבה</button>
            <FoldBox id="spActions" title="פעולות נוספות">
            {speakers.length>=2&&<div className="sp-swap">
              <div className="sp-swap-t">⇄ החלפת דוברים בכל התמליל</div>
              <select value={swA} onChange={e=>setSwA(e.target.value)}><option value="">בחרי דובר</option>{speakers.map((o,j)=><option key={j} value={j}>{o.name}</option>)}</select>
              <span>עם</span>
              <select value={swB} onChange={e=>setSwB(e.target.value)}><option value="">בחרי דובר</option>{speakers.map((o,j)=><option key={j} value={j}>{o.name}</option>)}</select>
              <button className="btn btn-primary btn-sm" disabled={swA===''||swB===''||swA===swB} onClick={()=>{act.swapSpeaker(+swA,+swB);setSwA('');setSwB('');}}>החלפה</button>
              <div className="sp-swap-h">כל מה שהמערכת שייכה לראשון יעבור לשני, ולהפך. אפשר לבטל.</div>
            </div>}
            {Object.values(unsureCounts).some(n=>n>0)&&<div style={{marginTop:6}}><button className="btn btn-ghost btn-sm" onClick={()=>act.spAction(0,'uns:all')} title="מסיר את סימון הלא-בטוח מכל הפסקאות. הדוברים עצמם לא משתנים">הסרת כל סימוני "לא בטוח" ({Object.values(unsureCounts).reduce((a,b)=>a+b,0)})</button></div>}
            {Object.values(verCounts).some(n=>n>0)&&<div style={{marginTop:6}}><button className="btn btn-ghost btn-sm" onClick={()=>act.spAction(0,'unver:all')} title="מסיר את סימון הדובר המאומת מכל הפסקאות. הדוברים עצמם לא משתנים, והמערכת תוכל לשנות אותם בזיהוי הבא">הסרת כל האימותים ({Object.values(verCounts).reduce((a,b)=>a+b,0)})</button></div>}
            <div style={{marginTop:6}}><button className="btn btn-ghost btn-sm" onMouseDown={e=>e.preventDefault()} onClick={act.openFix} title="טעית בדובר בכמה פסקאות אחרונות? מסמנים אותן ובוחרים את הדובר הנכון. מקלדת: F10">תיקון דובר לאחור (F10)</button></div>
            <div style={{marginTop:6}}><button className="btn btn-ghost btn-sm" onMouseDown={e=>e.preventDefault()} onClick={act.askName} title="שם לדובר של הפסקה שבה הסמן עומד. מקלדת: F9">שם לדובר של הפסקה (F9)</button></div>
            <div style={{marginTop:6}}><button className="btn btn-run btn-sm" disabled={!!act.quickBusy} onMouseDown={e=>e.preventDefault()} onClick={act.quickRedo} title="אחרי שתיקנת דובר בפסקה אחת או כמה: מריץ את הזיהוי מחדש על כל התמליל, והתיקונים שלך קבועים ומשמשים עוגן. אפשר לבטל למעלה">{act.quickBusy||'↻ זיהוי מחדש לפי התיקונים שלי'}</button></div>
            <div style={{marginTop:6}}><button className="btn btn-ghost btn-sm" onClick={act.openDetails} title="מי נכח בדיון הזה ושדות דף הייצוא (מותב, עדים...). אפשר להסיר מי שלא היה">פרטי הדיון</button></div>
            <div style={{marginTop:6}}><button className="btn btn-primary btn-sm" onClick={act.openSmart} title="ממלאים משתתפים ותפקידים, ו-Claude משייך מחדש כל פסקה">זיהוי דוברים מחדש</button>{' '}
              <button className="btn btn-ghost btn-sm" onClick={act.openVoiceId} title="משווה את הקול בכל פסקה לפסקאות המאומתות ✔ של כל דובר ומציע תיקונים. שום דבר לא משתנה בלי אישור">זיהוי לפי קול</button>{' '}
              <button className="btn btn-ghost btn-sm" onClick={act.clearSpChecks} title="מוריד את הפסים הצהובים של פסקאות לבדיקה">ניקוי סימוני בדיקה</button></div>
            </FoldBox>
            <datalist id="clientNames">{roster.map(c=><option key={c.name} value={c.name}>{c.full||''}</option>)}</datalist>
          </div>
  );
}

/* נקודות זמן ([[) */
export function TimeMarksCard({tms,goMark,delMark}){
  if(!tms.length)return null;
  return (
          <FoldCard id="tms" title="נקודות זמן" note={tms.length}>
            {!tms.length?<p className="tip" style={{marginTop:0}}>מקלידים [[ בתמליל, ונכנסת נקודת זמן מהמקום שבו ההקלטה עומדת. טוב למקומות לא ברורים שרוצים לחזור אליהם.</p>:
            <div className="tmlist">{tms.map((m,i)=>(
              <div key={i} className="tmrow"><button className="tmgo" onClick={()=>goMark(m)} title="מעבר למקום ולזמן בהקלטה">
                <b>{fmtTime(m.t,true)}</b><span>שורה {m.line}{m.before?': …'+m.before:''}</span></button>
                <button className="tmdel" onClick={()=>delMark(m)} title="מחיקת נקודת הזמן">×</button></div>))}</div>}
          </FoldCard>
  );
}

/* לבדיקה: מעבר בין סימונים ופסקאות בלי פיסוק */
export function ReviewCard({nav,np,markNav,nextUnpunct,resolveMark,ruleOff,kwOff,rulesAct}){
  return (
          <FoldCard id="review" title="לבדיקה" note={nav.count?nav.count+' סימונים':null}>
            <div className="row" style={{marginTop:0}}>
              <button className="btn btn-ghost btn-sm" onClick={()=>markNav(-1)}>‹</button>
              <span className="count">{nav.count?(nav.cur>=0?`${nav.cur+1} מתוך ${nav.count}`:`${nav.count} סימונים`):'אין ✓'}</span>
              <button className="btn btn-ghost btn-sm" onClick={()=>markNav(1)}>›</button>
            </div>
            <div className="row"><button className="btn btn-ghost btn-sm" onClick={nextUnpunct} title="פסקאות שלא מסתיימות בנקודה, פסיק, סימן שאלה וכו'">פסקה בלי פיסוק בסוף ›</button>
              {np!=null&&<span className="count">{np?np+' פסקאות':'אין ✓'}</span>}</div>
            {nav.cur>=0&&<div className="markinfo" style={{marginTop:8}}>
              {nav.info&&nav.info.word&&<div className="mi-where">שורה {nav.info.line}: <b>"{nav.info.word}"</b>{nav.info.same>1?<span className="ex"> (מופיע {nav.info.same} פעמים)</span>:null}</div>}
              {nav.info&&nav.info.r&&(nav.info.auto
                ?<span>תוקן לבד: <b>{nav.info.r.wrong}</b> ← <b>{nav.info.r.right}</b></span>
                :<span>חשוד: אולי <b>{nav.info.r.right}</b>?</span>)}
              {nav.info&&nav.info.r&&<span className="ex">{nav.info.ctx?ctxLabel(nav.info.ctx):`ביטחון ${Math.round(confidence(nav.info.r)*100)}%`}</span>}
              {nav.info&&nav.info.kw&&<span>מילה רגישה מהרשימה שלך בהגדרות (סימון אדום): לא טעות, רק מקום שכדאי לשמוע שוב. בדרך כלל סכומים והצהרות כמו "שילמתי" או "לא חתמתי".</span>}
              {nav.info&&nav.info.gen&&<span>{nav.info.gen==='f'?'דוברת':'דובר'}, אבל כתוב "{nav.info.word}". אולי <b>{nav.info.fix}</b>?</span>}
              <div className="row" style={{marginTop:4}}>
                {nav.info&&nav.info.r&&(nav.info.auto
                  ?<button className="btn btn-danger btn-sm" onClick={()=>resolveMark(nav.info.rw)}>להחזיר</button>
                  :<button className="btn btn-primary btn-sm" onClick={()=>resolveMark(nav.info.rr)}>להחליף</button>)}
                {nav.info&&nav.info.gen&&<button className="btn btn-primary btn-sm" onClick={()=>resolveMark(nav.info.fix)}>להחליף</button>}
                <button className="btn btn-ok btn-sm" onClick={()=>resolveMark()}>✓ תקין</button>
              </div>
              {nav.info&&nav.info.kw&&kwOff&&<button className="btn btn-ghost btn-sm" style={{marginTop:4}} onClick={()=>kwOff(nav.info.word)}>
                להפסיק לסמן "{nav.info.word}" כרגישה</button>}
              {nav.info&&nav.info.r&&!nav.info.auto&&nav.info.same>1&&<button className="btn btn-ghost btn-sm" style={{marginTop:4}} onClick={()=>ruleOff(nav.info.r)}>
                "{nav.info.r.wrong}" תמיד תקין, לא לסמן יותר</button>}
            </div>}
            {rulesAct&&<div className="row" style={{marginTop:8}}>
              <button className="btn btn-ghost btn-sm" onClick={rulesAct.open} title="עובר על התמליל עם כל מה שהמערכת למדה עד היום, ומראה מה ישתנה לפני שמשנים">החלת הכללים של היום</button>
              {rulesAct.cross&&<button className="btn btn-ghost btn-sm" onClick={rulesAct.cross} title="בודק אם התיקונים שעשית בתמליל הזה מופיעים גם בקבצים אחרים של הלקוח שעוד לא נמסרו, ומראה מה ישתנה לפני שמשנים">תיקון חוזר בקבצי הלקוח</button>}
              {rulesAct.teach&&<button className="btn btn-ghost btn-sm" onMouseDown={e=>e.preventDefault()} onClick={rulesAct.teach} title="מסמנים מילה בתמליל ולוחצים כאן (או Ctrl+5): מה היא צריכה להיות, או שהיא תקינה">ללמד מילה (Ctrl+5)</button>}
              {rulesAct.punct&&<button className="btn btn-ghost btn-sm" onClick={rulesAct.punct} title="הצעות לפסיקים ונקודות לפי מה שתיקנת בעבודות קודמות (הלמידה). שום דבר לא משתנה לפני שמאשרים. כללי האקדמיה נמצאים בכפתור 'פיסוק לפי האקדמיה' בכרטיס הסיום">פיסוק לפי התיקונים שלי</button>}
              {rulesAct.spell&&<button className="btn btn-ghost btn-sm" disabled={!!rulesAct.spellBusy} onClick={rulesAct.spell} title="Claude עובר על התמליל ומציע תיקון לשגיאות כתיב ברורות בלבד (מועץ עיר ← מועצת עיר). שום דבר לא משתנה לפני שמאשרים">{rulesAct.spellBusy||'שגיאות כתיב (Claude)'}</button>}
              {rulesAct.verbs&&<button className="btn btn-ghost btn-sm" onClick={rulesAct.verbs} title="מחפש פעלים שלא מתאימים לכינוי שלפניהם (אני יהיה ← אני אהיה) ומציע תיקון לאישור">התאמת גוף בפעלים</button>}
              {rulesAct.canUndo&&<button className="btn btn-primary btn-sm" onClick={rulesAct.undo}>↶ ביטול</button>}</div>}
          </FoldCard>
  );
}

/* תגיות (Alt+1..9) */
export function TagsCard({allTags,blockCount,tagClick,onNote}){
  return (
          <FoldCard id="tags" title="תגיות">
            <div className="tags">
              {allTags.map((t,i)=><button key={i} className={'tag'+(i<blockCount?' blk':'')} onMouseDown={e=>e.preventDefault()} onClick={()=>tagClick(t)}
                title={i<9?'Alt+'+(i+1):''}>{i<9&&<small>{i+1}</small>}{t}</button>)}
            </div>
            {onNote&&<button className="btn btn-ghost btn-sm" style={{marginTop:6}} onMouseDown={e=>e.preventDefault()} onClick={onNote} title="Alt+0 או F9">הערה חופשית… (Alt+0)</button>}
            <Help><p className="tip">לחיצה מכניסה את התגית בסוגריים במקום הסמן. Alt ומספר עושים את אותו דבר מהמקלדת. את הרשימה עורכים בהגדרות.</p></Help>
          </FoldCard>
  );
}

/* הערת תיאור חזותי (F7): נכנסת לתמליל כשורה בלי דובר, במקום שבו ההשמעה עומדת ברגע הלחיצה */
export function VisualCard({open,t,fmt,isVideo,onOpen,onSubmit,onCancel}){
  const [txt,setTxt]=useState('');
  const ref=useRef(null);
  useEffect(()=>{if(open&&ref.current)ref.current.focus();},[open]);
  return (
    <FoldCard id="visual" title={'הערה חזותית'+(isVideo?'':' (לוידאו)')}>
      {!open?<button className="btn btn-ghost btn-sm" onMouseDown={e=>e.preventDefault()} onClick={onOpen} title="מקלדת: F7">הוספת הערה חזותית (F7)</button>
        :<>
          <textarea ref={ref} rows={3} style={{width:'100%'}} value={txt} placeholder="מה רואים? למשל: הדובר מצביע על המסך"
            onChange={e=>setTxt(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(txt.trim()){onSubmit(txt);setTxt('');}}else if(e.key==='Escape'){e.preventDefault();onCancel();}}}/>
          <div className="row"><button className="btn btn-run btn-sm" disabled={!txt.trim()} onClick={()=>{onSubmit(txt);setTxt('');}}>הוספה (Enter)</button>
            <button className="btn btn-ghost btn-sm" onClick={onCancel}>ביטול (Esc)</button></div>
          {t!=null&&<p className="tip">תיכנס בזמן ההשמעה שבו לחצת: {Math.floor(t/60)}:{String(Math.floor(t%60)).padStart(2,'0')}</p>}
        </>}
      <Help><p className="tip">F7 עוצר את ההשמעה, ואחרי Enter ההשמעה ממשיכה. ההערה נכנסת כשורה נפרדת בלי דובר, בנוסח "{fmt}", וגם בייצוא. את הנוסח עורכים בהגדרות.</p></Help>
    </FoldCard>
  );
}

/* ייצוא, סיום ולמידה, מעבר לסקירה */
export function FinishCard({busy,msg,lastLearn,preview,onPreview,onExport,onFinish,onReview,onPreCheck,onPunctSuggest,onFinalCheck}){
  return (
          <div className="side-card">
            <button className="btn btn-primary" style={{width:'100%',marginBottom:6}} onClick={onExport}>ייצוא ל-Word…</button>
            <button className="btn btn-run" onClick={onFinish} disabled={busy}>{busy?'לומדת...':'סיום ולמידה'}</button>
            <button className="btn btn-ghost btn-sm" style={{marginTop:4}} onClick={onPreview} title="מראה מה המערכת תלמד מהתיקונים שעשית עד עכשיו. לא שומר כלום, השמירה רק ב'סיום ולמידה' או בייצוא">מה ילמד מהתיקונים שלי עד עכשיו</button>
            {preview&&(preview.length?<LearnedList items={preview} open/>:<p className="tip">עוד לא תיקנת מילים בתמליל הזה, אז אין מה ללמוד.</p>)}
            {lastLearn&&<p className="tip" style={{marginTop:4}}>למידה אחרונה: {new Date(lastLearn.at).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}. {lastLearn.msg}</p>}
            {lastLearn&&<LearnedList items={lastLearn.items}/>}
            {msg&&<div className="learnmsg">{msg}</div>}
            <button className="btn btn-ghost btn-sm" style={{marginTop:4,width:'100%'}} onClick={onFinalCheck} title="מנגן ברצף רק את הפסקאות המסומנות (לבדיקה, דובר לא בטוח, מילים חשודות), עם כמה שניות לפני כל אחת. בדיקה נוספת, לא במקום האזנה מלאה">🎧 בדיקה סופית בקול</button>
            <div className="row"><button className="btn btn-ghost btn-sm" onClick={onPreCheck}>בדיקה לפני ייצוא</button><button className="btn btn-ghost btn-sm" onClick={onPunctSuggest} title="פסיק לפני ו' החיבור, נקודתיים לפני ציטוט, סימן כפול. לא תלוי בלמידה">פיסוק לפי האקדמיה</button><button className="btn btn-ghost btn-sm" onClick={onReview}>לסקירה ←</button></div>
            <Help><p className="tip">הלמידה נשמרת רק ב"סיום ולמידה" או בייצוא. עד אז התיקונים רק בתמליל הזה.</p><p className="tip">שמירה אוטומטית תוך שתי שניות. לחיצה על מספר שורה, או Ctrl ולחיצה על מילה, מקפיצה את ההקלטה לשם.</p></Help>
          </div>
  );
}
