'use client';
import ShortcutsCard from './ShortcutsCard.js';
import WordRulesCard from './WordRulesCard.js';
import {OPTIONS} from '../lib/files.js';
import {runPipeline,stripAll,DEFAULT_PARAMS} from '../lib/engine.js';
import {useEffect,useState} from 'react';
import {visualOf,DEFAULT_VISUAL} from '../lib/visual.js';
import {KEEP_REPEAT,cleanRepeatWord,repeatKeepList} from '../lib/engine.js';
import {TYPING_RULES,typingOf,tagsOf,DEFAULT_TIME_EXCEPTIONS} from '../lib/typing.js';
import {numStylesOf,REF_WORDS} from '../lib/numbers.js';
import {DEFAULT_PLAYER,ACTIONS,PEDAL_NAMES,connectPedal,autoConnectPedal,onPedal,onPedalStatus,pedalSupported} from '../lib/pedal.js';

// החלפה אוטומטית בזמן הקלדה
export const THEMES=[['classic','מקורי','כחול כהה עם פס כתום'],['calm','שקט','בהיר ולבן, כחול אחד'],['brand','כחול הלוגו','פס כחול אחד, הנגן באותו כחול'],['night','לילה','כהה ורך לעיניים']];
function ThemeCard({settings,setSettings}){
  const cur=settings.theme||'brand';
  return (
    <div className="card">
      <h2>עיצוב</h2>
      <div className="themes">
        {THEMES.map(([k,l,d])=>(
          <button key={k} className={'theme-opt'+(cur===k?' on':'')} onClick={()=>setSettings({theme:k})}>
            <span className={'sw sw-'+k}/><b>{l}</b><small>{d}</small></button>))}
      </div>
    </div>
  );
}

// כללי הקלדה כלליים ותגיות
// צורות מספרים שנלמדו מהתיקונים: "שלוש נקודה שלוש" ← 3.3, ומילים שאחריהן מספר תמיד בספרות
function NumStyles({settings,setSettings}){
  const st=numStylesOf(settings);
  const [add,setAdd]=useState('');
  const save=patch=>setSettings({numStyles:{...(settings.numStyles||{}),...patch}});
  const remove=w=>save({after:st.after.filter(x=>x!==w),removed:[...(st.removed||[]).filter(x=>x!==w),w]});
  const addWord=()=>{const w=add.trim();if(!w||st.after.includes(w))return setAdd('');save({after:[...st.after,w],removed:(st.removed||[]).filter(x=>x!==w)});setAdd('');};
  const odd=st.after.filter(w=>!REF_WORDS.includes(w));
  const clean=()=>save({after:st.after.filter(w=>REF_WORDS.includes(w)),removed:[...new Set([...(st.removed||[]),...odd])]});
  return (<>
    <h3 style={{marginTop:14}}>צורות מספרים</h3>
    <p className="hint">המערכת לומדת מהתיקונים שלך: כשאת כותבת "סעיף 3" במקום "סעיף שלוש", מעכשיו כל מספר אחרי "סעיף" נכתב בספרות, גם בתמליל הפתוח וגם בקבצים הבאים.</p>
    <label className="opt"><input type="checkbox" checked={st.dotted!==false} onChange={e=>save({dotted:e.target.checked})}/><span>מספר עם נקודה: "שלוש נקודה שלוש" ← 3.3, "אחת נקודה ארבע" ← 1.4</span></label>
    <div><small>מספר אחרי המילים האלה נכתב תמיד בספרות (סעיף חמש ← סעיף 5):</small></div>
    <div className="numsty-list">
      {st.after.map(w=><span key={w} className="chip" style={REF_WORDS.includes(w)?undefined:{background:'#fff3cd'}} title={REF_WORDS.includes(w)?undefined:'מילה לא רגילה. אם היא נלמדה בטעות, מספרים קטנים אחריה יהפכו לספרות'}>{w}<button title="הסרה" onClick={()=>remove(w)}>✕</button></span>)}
      <input type="text" value={add} placeholder="מילה נוספת" style={{width:110}} onChange={e=>setAdd(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addWord();}}/>
      <button className="btn btn-ghost btn-sm" onClick={addWord}>הוספה</button>
    </div>
    {odd.length>0&&<div className="hint" style={{marginTop:6}}>מילים בצהוב אינן מילות הפניה רגילות ({odd.join(', ')}). אם לא הוספת אותן בכוונה, הן גורמות למספרים קטנים להפוך לספרות. <button className="btn btn-ghost btn-sm" onClick={clean}>הסרת כל המילים בצהוב</button></div>}
  </>);
}

/* חריגים לכלל "מילה שחוזרת מקבלת פסיק": מילים שנכתבות פעמיים בלי פסיק (לאט לאט). כל הרשימה שלי: מוסיפים, מוחקים, ומחזירים את ברירת המחדל */
function RepeatKeep({settings,setSettings}){
  const list=repeatKeepList(settings);
  const [add,setAdd]=useState('');
  const save=l=>setSettings({repeatKeepAll:l});
  const addWord=()=>{const w=cleanRepeatWord(add);if(!w)return;if(!list.includes(w))save([...list,w]);setAdd('');};
  return (<div style={{marginTop:6}}>
    <small>חריגים לפסיק בין שתי מילים זהות: המילים האלה נשארות בלי פסיק (לאט לאט, בדיוק בדיוק). הרשימה כולה שלך: אפשר למחוק כל מילה, להוסיף מילה או צמד ("מאוד מאוד"), ולהחזיר את ברירת המחדל</small>
    <div className="numsty-list">
      {list.map(w=><span key={w} className="chip">{w}<button title="הסרה" onClick={()=>save(list.filter(x=>x!==w))}>✕</button></span>)}
      <input type="text" value={add} placeholder="מילה או צמד" style={{width:130}} onChange={e=>setAdd(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addWord();}}/>
      <button className="btn btn-ghost btn-sm" onClick={addWord}>הוספה</button>
      <button className="btn btn-ghost btn-sm" onClick={()=>{if(confirm('להחזיר את רשימת ברירת המחדל? המילים שהוספת יימחקו.'))save([...KEEP_REPEAT]);}}>החזרת ברירת מחדל</button>
    </div>
  </div>);
}

function TypingCard({settings,setSettings}){
  const {styles:_st,academy:_ac,...T}=typingOf(settings);
  const tags=tagsOf(settings);
  const setTags=(k,txt)=>setSettings({tags:{...tags,[k]:txt.split('\n').map(x=>x.trim().replace(/^\(|\)$/g,'')).filter(Boolean)}});
  return (
    <div className="card">
      <h2>כללי הקלדה ותגיות</h2>
      <p className="hint">תיקונים קטנים שקורים לבד בזמן ההקלדה, במסך העבודה ובסקירה. Ctrl+Z מבטל כל תיקון.</p>
      {TYPING_RULES.map(([k,label])=>(
        <label key={k} className="opt"><input type="checkbox" checked={T[k]} onChange={e=>setSettings({typing:{...T,[k]:e.target.checked}})}/><span>{label}</span></label>))}
      {T.repeatComma&&<RepeatKeep settings={settings} setSettings={setSettings}/>}
      {T.times&&<label style={{display:'block',marginTop:6}}><small>ביטויים שלא יהפכו לשעה (אלא אם מוסיפים י, ע או פ בסוף). שורה לכל ביטוי</small>
        <textarea rows={3} style={{width:'100%'}} defaultValue={(T.timeExceptions||DEFAULT_TIME_EXCEPTIONS).join('\n')}
          onBlur={e=>setSettings({typing:{...T,timeExceptions:e.target.value.split('\n').map(x=>x.trim()).filter(Boolean)}})}/></label>}
      <NumStyles settings={settings} setSettings={setSettings}/>
      <h3 style={{marginTop:14}}>תגיות</h3>
      <p className="hint">מופיעות בצד מסך העבודה ונכנסות לתמליל בסוגריים. שורה לכל תגית. Alt+1 עד Alt+9 מכניסים את תשע הראשונות.</p>
      <div className="row" style={{alignItems:'flex-start'}}>
        <label style={{flex:1}}><small>תגיות אירוע (צוחקים, רעשי רקע)</small>
          <textarea rows={8} style={{width:'100%'}} defaultValue={tags.block.join('\n')} onBlur={e=>setTags('block',e.target.value)}/></label>
        <label style={{flex:1}}><small>תגיות בתוך משפט (צוחק, נאנח)</small>
          <textarea rows={8} style={{width:'100%'}} defaultValue={tags.inline.join('\n')} onBlur={e=>setTags('inline',e.target.value)}/></label>
      </div>
      <h3 style={{marginTop:14}}>הערות תיאור חזותי (וידאו)</h3>
      <p className="hint">F7 במסך העבודה, או הכפתור בצד, מוסיף שורה בלי דובר במקום שבו ההשמעה נמצאת. {'{טקסט}'} הוא מה שמקלידים, ו-{'{זמן}'} (לא חובה) הוא מיקום ההשמעה, למשל 00:12:05.</p>
      <label style={{display:'block'}}><small>נוסח ההערה</small>
        <input type="text" dir="rtl" style={{width:'100%'}} defaultValue={visualOf(settings).format}
          onBlur={e=>{const v=e.target.value.trim();setSettings({visual:{...visualOf(settings),format:v.includes('{טקסט}')?v:DEFAULT_VISUAL.format}});if(!v.includes('{טקסט}'))e.target.value=DEFAULT_VISUAL.format;}}/></label>
      <label className="opt"><input type="checkbox" checked={visualOf(settings).pause} onChange={e=>setSettings({visual:{...visualOf(settings),pause:e.target.checked}})}/><span>לעצור את ההשמעה בזמן הקלדת ההערה ולהמשיך אחריה</span></label>
      <label className="opt"><input type="checkbox" checked={settings.autoHeb===true} onChange={e=>setSettings({autoHeb:e.target.checked})}/><span>פתיחת הצעות כתיב של Claude אוטומטית בעבודה חדשה (שירות בתשלום לפי שימוש; לא תיקון לשוני אוטומטי)</span></label>
    </div>
  );
}

// הגדרות הנגן והפדל
function PlayerCard({settings,setSettings}){
  const P={...DEFAULT_PLAYER,...(settings.player||{})};
  const setP=patch=>setSettings({player:{...(settings.player||{}),...patch}});
  const [st,setSt]=useState({connected:false});
  const [last,setLast]=useState(null);
  const [err,setErr]=useState('');
  useEffect(()=>{autoConnectPedal();const a=onPedalStatus(setSt);const b=onPedal(e=>{if(e.type==='down')setLast(e.bit);});return ()=>{a();b();};},[]);
  const bits=[...new Set([1,2,4,...Object.keys(P.pedalMap).map(Number),...(last?[last]:[])])].sort((a,b)=>a-b);
  return (
    <div className="card">
      <h2>הקלטה ופדל</h2>
      <p className="hint">הפדל מתחבר ישירות לכרום או ל-Edge. מחברים פעם אחת, ומאז הוא מתחבר לבד. אם התוכנה של השותפה פתוחה ותופסת את הפדל, צריך לסגור אותה בזמן העבודה כאן.</p>
      <div className="row" style={{marginTop:0}}>
        {st.connected?<span className="badge b-auto">מחובר: {st.name}</span>:<span className="badge b-off">לא מחובר</span>}
        {pedalSupported()?<>
          <button className="btn btn-primary btn-sm" onClick={()=>connectPedal().catch(e=>setErr(e.message))}>חיבור פדל Infinity</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>connectPedal(true).catch(e=>setErr(e.message))}>פדל אחר</button></>
          :<span className="err">הדפדפן הזה לא תומך בפדל. צריך כרום או Edge.</span>}
      </div>
      {st.connected&&<p className="hint" style={{marginTop:8}}>לחצי על כל רגל כדי לבדוק: {last?<b>נלחצה {PEDAL_NAMES[last]||('רגל '+last)}</b>:'עוד לא נלחצה רגל'}</p>}
      {err&&<p className="err">{err}</p>}
      {bits.map(b=>(
        <div key={b} className="param"><span><b>{PEDAL_NAMES[b]||('רגל '+b)}</b>{last===b&&<span className="badge b-auto" style={{marginRight:6}}>נלחצה עכשיו</span>}</span>
          <select value={P.pedalMap[b]||'none'} onChange={e=>setP({pedalMap:{...P.pedalMap,[b]:e.target.value}})}>
            {ACTIONS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>))}
      <div className="param"><span><b>רגל ההפעלה</b><small>לחיצה מפעילה ועוצרת, או מתנגן רק כל עוד הרגל לחוצה</small></span>
        <select value={P.playMode} onChange={e=>setP({playMode:e.target.value})}><option value="toggle">לחיצה מפעילה ועוצרת</option><option value="hold">מתנגן כל עוד לחוצה</option></select></div>
      <div className="param"><span><b>חזרה אחורה בכל עצירה</b><small>בשניות. 0 = בלי חזרה</small></span>
        <input type="number" className="numin" min={0} max={10} step={0.5} value={P.backOnPause} onChange={e=>setP({backOnPause:Math.max(0,Math.min(10,+e.target.value||0))})}/></div>
      <div className="param"><span><b>קפיצה ברגל קדימה ואחורה</b><small>בשניות. רגל לחוצה ממשיכה לקפוץ</small></span>
        <input type="number" className="numin" min={1} max={30} step={1} value={P.pedalStep} onChange={e=>setP({pedalStep:Math.max(1,Math.min(30,+e.target.value||3))})}/></div>
      <div className="param"><span><b>לחיצה על מילה בתמליל</b><small>Ctrl ולחיצה, או לחיצה על מספר השורה, תמיד מקפיצים את ההקלטה לשם</small></span>
        <select value={P.clickSeek||'ctrl'} onChange={e=>setP({clickSeek:e.target.value})}>
          <option value="ctrl">רק עם Ctrl</option><option value="paused">מקפיצה כשההקלטה עצורה</option><option value="always">תמיד מקפיצה</option></select></div>
      <div className="param"><span><b>גלילה אחרי ההקלטה</b><small>הפסקה שמושמעת נגללת לקו הכתיבה (או למרכז), אבל לא בזמן שאת מקלידה</small></span>
        <input type="checkbox" checked={!!P.autoScroll} onChange={e=>setP({autoScroll:e.target.checked})}/></div>
      <div className="param"><span><b>הדגשת המקום המושמע</b><small>שלוש מילים בפסקה מודגשות לפי מיקום ההקלטה (הערכה, כי אין זמן לכל מילה). לא נכנס לשמירה ולא לייצוא. קיצור: Alt+H</small></span>
        <input type="checkbox" checked={P.wordHi!==false} onChange={e=>setP({wordHi:e.target.checked})}/></div>
      <div className="param"><span><b>קו כתיבה קבוע</b><small>השורה שמקלידים בה, והפסקה שמושמעת, נשארות בגובה הזה במסך (באחוזים מלמעלה). 0 מכבה. אפשר גם לגרור את הסימן ▸ בצד הדף</small></span>
        <input type="number" className="numin" min={0} max={85} step={5} value={P.focusLine??40} onChange={e=>setP({focusLine:Math.max(0,Math.min(85,+e.target.value||0))})}/></div>
      <p className="hint" style={{marginTop:12}}>מקשים במקום פדל (F2, F3, F4) משנים בעמוד "קיצורי מקלדת" בתפריט הצד.</p>
    </div>
  );
}

const SAMPLE='דוברת: בחמישה עשר בספטמבר אלפיים עשרים וחמש, בשעה שלוש וחצי, הוא אמר "אני לא חתמתי" על שנים עשר אלף שקל... [inaudible]\nדובר: [crosstalk] ממש לא!';

// כל פרמטר: מפתח, כותרת, הסבר, סוג, אפשרויות
const PARAMS=[
  ['dateSep','מפריד בתאריך','15.09.26 או 15/09/26 או 15-09-26','sel',[['.','נקודה'],['/','לוכסן'],['-','מקף']]],
  ['dateYear','שנה בתאריך','26 או 2026','sel',[[2,'שתי ספרות'],[4,'ארבע ספרות']]],
  ['datePrefixDash','מקף אחרי תחילית','ב-15.09.26 או ב15.09.26','bool'],
  ['timePad','אפס לפני שעה חד-ספרתית','03:30 או 3:30','bool'],
  ['numMin','מספרים במילים עד','עד המספר הזה כותבים במילים, מעליו בספרות. אחוזים ומיליונים תמיד בספרות','num'],
  ['thousands','פסיק אלפים','12,000 או 12000','bool'],
  ['ellipsisTo','במקום שלוש נקודות','מה נכנס במקום "..."','sel',[[',','פסיק'],['.','נקודה']]],
  ['keepExclaim','להשאיר סימני קריאה','כבוי: כל סימן קריאה הופך לנקודה (?! הופך ל-?)','bool'],
  ['quoteChar','סימן לציטוט','במה מחליפים מירכאות של ציטוט','sel',[["'","גרש '"],['"','מירכאות "']]],
  ['unclearText','נוסח "לא ברור"','מה נכתב במקום [inaudible]','text'],
  ['crossText','נוסח לחפיפה עם קושי בפענוח','רק כאשר סומן קושי בפענוח במפורש. [crosstalk] לבדו הופך ל-(מדברים יחד).','text']
];

/* ---------- דפי ייצוא ---------- */
const SECTIONS=[
  ['typing','הקלדה'],
  ['player','נגן ופדל'],
  ['keys','קיצורי מקלדת'],
  ['words','כללים במילים'],
  ['rules','כללי התיקון'],
  ['learn','למידה ומילים רגישות'],
  ['look','עיצוב'],
];

export default function SettingsTab({settings,setSettings}){
  const [sec0,setSec]=useState(()=>{try{return localStorage.getItem('timlul-settings-sec');}catch(e){return null;}});
  const sec=SECTIONS.some(([k])=>k===sec0)?sec0:'typing';
  const go=k=>{setSec(k);try{localStorage.setItem('timlul-settings-sec',k);}catch(e){}window.scrollTo(0,0);};
  const opts=settings.opts||{};
  const setOpt=(id,v)=>setSettings({opts:{...opts,[id]:v}});
  const pct=k=><input type="number" className="numin" min={0} max={100} value={Math.round((settings[k]||0)*100)}
    onChange={e=>setSettings({[k]:Math.max(0,Math.min(100,+e.target.value))/100})}/>;
  const prm={...DEFAULT_PARAMS,...(settings.params||{})};
  const setPrm=(k,v)=>setSettings({params:{...(settings.params||{}),[k]:v}});
  const changed=Object.keys(DEFAULT_PARAMS).filter(k=>prm[k]!==DEFAULT_PARAMS[k]);
  let sample='';
  if(sec==='rules')try{sample=runPipeline(SAMPLE,{verbatim:true,opts:{...opts,optKw:false,optForeign:false},params:prm,year:'2026'}).lines
    .map(l=>(l.speaker?l.speaker+': ':'')+stripAll(l.content)).join('\n');}catch(e){sample='';}

  return (
    <div className="settings">
      <nav className="set-nav">
        {SECTIONS.map(([k,l])=><button key={k} className={sec===k?'on':''} onClick={()=>go(k)}>{l}</button>)}
        <p className="tip">הכול נשמר לבד ומשותף לכל המחשבים שלך. דפי הייצוא וההחלפות האוטומטיות בעמודים משלהם בתפריט העליון.</p>
      </nav>
      <div className="set-body">
        {sec==='typing'&&<TypingCard settings={settings} setSettings={setSettings}/>}
        {sec==='player'&&<PlayerCard settings={settings} setSettings={setSettings}/>}
        {sec==='keys'&&<ShortcutsCard settings={settings} setSettings={setSettings}/>}
        {sec==='words'&&<WordRulesCard settings={settings} setSettings={setSettings}/>}
        {sec==='rules'&&<>
          <div className="card">
            <h2>מה המערכת מתקנת בפלט של תוכנת התמלול</h2>
            <p className="hint">תמלול מילולי: מילות היסוס, חזרות וחלקי גמגום נשמרים גם בישיבות. עריכת נוסח נקי היא שלב נפרד.</p>
            {OPTIONS.filter(([id])=>id!=='optDropAh'&&id!=='optStutterKeep').map(([id,b,sm])=>(
              <label key={id} className="opt"><input type="checkbox" checked={opts[id]!==false} onChange={e=>setOpt(id,e.target.checked)}/>
                <span><b>{b}</b><small>{sm}</small></span></label>))}
          </div>
          <div className="card">
            <h2>ניסוח הכללים</h2>
            <p className="hint">כאן משנים איך כל כלל כותב. ברירת המחדל היא כללי הבית, ושינוי חל על כל תמליל מהרגע הזה.</p>
            {PARAMS.map(([k,b,sm,type,choices])=>(
              <div key={k} className="param">
                <span><b>{b}</b>{prm[k]!==DEFAULT_PARAMS[k]&&<span className="badge b-flag" style={{marginRight:6}}>שונה</span>}<small>{sm}</small></span>
                {type==='bool'&&<input type="checkbox" checked={!!prm[k]} onChange={e=>setPrm(k,e.target.checked)}/>}
                {type==='num'&&<input type="number" className="numin" min={0} max={99} value={prm[k]} onChange={e=>setPrm(k,Math.max(0,Math.min(99,+e.target.value||0)))}/>}
                {type==='text'&&<input type="text" value={prm[k]} onChange={e=>setPrm(k,e.target.value)}/>}
                {type==='sel'&&<select value={String(prm[k])} onChange={e=>{const c=choices.find(([v])=>String(v)===e.target.value);setPrm(k,c[0]);}}>
                  {choices.map(([v,l])=><option key={String(v)} value={String(v)}>{l}</option>)}</select>}
              </div>))}
            <div className="sample"><b>דוגמה עם ההגדרות שלך:</b><br/>{sample.split('\n').map((l,i)=><div key={i}>{l}</div>)}</div>
            {changed.length>0&&<div className="row"><button className="btn btn-ghost btn-sm" onClick={()=>setSettings({params:{}})}>חזרה לכללי הבית</button></div>}
          </div>
        </>}
        {sec==='learn'&&<>
          <div className="card">
            <h2>מתי המערכת מתקנת לבד</h2>
            <p className="hint">הביטחון של טעות עולה בכל פעם שתתקני אותה, ויורד בכל פעם שאותה מילה מופיעה ותשאירי אותה.</p>
            <div className="row"><span>תיקון אוטומטי מביטחון של</span>{pct('autoConf')}<span>%, ורק אחרי</span>
              <input type="number" className="numin" min={1} value={settings.autoMin} onChange={e=>setSettings({autoMin:Math.max(1,+e.target.value||1)})}/><span>תיקונים שלך</span></div>
            <div className="row"><span>סימון לבדיקה מביטחון של</span>{pct('flagConf')}<span>%</span></div>
          </div>
          <div className="card">
            <h2>מילים רגישות לבדיקה מול ההקלטה</h2>
            <p className="hint">אופציונלי: מילים שטעות בהן משנה משמעות (למשל "שילמתי", "לא חתמתי"). מסומנות באדום. מפרידים בפסיקים. ריק = אין סימון.</p>
            <textarea id="kwList" value={settings.kw} onChange={e=>setSettings({kw:e.target.value})}/>
          </div>
        </>}
        {sec==='look'&&<ThemeCard settings={settings} setSettings={setSettings}/>}
      </div>
    </div>
  );
}
