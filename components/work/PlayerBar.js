'use client';
// הנגן שבראש מסך העבודה: שם העבודה, שעון גדול, כפתורי קפיצה, מהירות ופס התקדמות.
// רק תצוגה: כל הפעולות מגיעות ממסך העבודה. children = תגית ה-audio עצמה.
import {useState} from 'react';
import {fmtTime} from '../../lib/doc.js';
import {mb} from '../../lib/audio.js';
import RangeInputs from './RangeInputs.js';
import {rangesOf,rangeIndexAt,clock} from '../../lib/range.js';
import {MODES} from './useAudioTools.js';
import {pedalSupported} from '../../lib/pedal.js';
import {SOLO_MODES} from '../../lib/soloSpeaker.js';
import OverlapSplit from './OverlapSplit.js';

// חצים כ-SVG, כדי שהדפדפן לא יהפוך אותם בכיוון ימין-לשמאל (» ו-« מתהפכים שם).
// אחורה = חץ לימין, קדימה = חץ לשמאל, כמו הכיוון שבו הכפתור יושב על המסך.
const Arrow=({right})=><svg width="18" height="10" viewBox="0 0 18 10" aria-hidden="true" style={{transform:right?'none':'scaleX(-1)'}}><path d="M1 1l4 4-4 4M8 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>;

export default function PlayerBar({work,onRename,file,pedal,onConnectPedal,saved,src,handle,reopen,openAudio,onPickFile,detachRecording,changingAudio,audioRevision,
  cur,dur,playing,jump,toggle,rate,setRate,seekTo,err,children,onRange,isVideo,videoSize,hideVideo,setVideo,focus,onFocus,zoom=100,onZoom,focusShow={},onFocusShow,showSections,onRec,recOpen,tools,onVoiceId,panels=[],volume,mode,tracksUi,spkName,spkGain=1,onSpkGain,solo,onSolo,onSoloMode,onTurn,aud={},onSlowRate,auRef,setErr}){
  const rgs=rangesOf(work.meta),rg=rgs.length?rgs:null;
  const [rgOpen,setRgOpen]=useState(false);
  const rgIdx=rg?rangeIndexAt(rgs,cur,dur):-1;
  const [fsOpen,setFsOpen]=useState(false);
  const pct=dur?Math.min(100,cur/dur*100):0;
  return (
      <div className={'player'+(focus?' mini':'')}>
        <button type="button" className="pl-focus" onClick={onFocus} title={focus?'חזרה לתצוגה הרגילה (Esc)':'מסך מלא: רק התמליל והנגן, בלי דוברים וסעיפים'}>
          {focus?'✕ יציאה ממסך מלא (Esc)':'⛶ מסך מלא'}</button>
        {!focus&&panels.length>0&&<div className="pl-panels" dir="rtl">
          <div className="pl-pg">{panels.slice(0,Math.ceil(panels.length/2)).map(b=><PanelBtn key={b.id} b={b}/>)}</div>
          <div className="pl-pg">{panels.slice(Math.ceil(panels.length/2)).map(b=><PanelBtn key={b.id} b={b}/>)}</div>
        </div>}
        <div className="pl-zoom" title="הגדלת התצוגה של התמליל. גם: Ctrl ו-+ / - / 0, או Ctrl וגלגלת העכבר">
          <button type="button" onClick={()=>onZoom(zoom-10)} aria-label="הקטנה">−</button>
          <button type="button" className="zv" onClick={()=>onZoom(100)} title="חזרה ל-100%">{zoom}%</button>
          <button type="button" onClick={()=>onZoom(zoom+10)} aria-label="הגדלה">+</button>
          <button type="button" onClick={()=>setFsOpen(o=>!o)} title="מה להציג במסך המלא" aria-expanded={fsOpen}>☰ מסך מלא: מה להציג</button>
        </div>
        {fsOpen&&<div className="pl-fshow" dir="rtl">
          <b>במסך מלא להציג גם:</b>
          <label><input type="checkbox" checked={!!focusShow.speakers} onChange={e=>onFocusShow({speakers:e.target.checked})}/> דוברים</label>
          {showSections&&<label><input type="checkbox" checked={!!focusShow.sections} onChange={e=>onFocusShow({sections:e.target.checked})}/> סעיפים</label>}
          <label><input type="checkbox" checked={!!focusShow.rec} onChange={e=>onFocusShow({rec:e.target.checked})}/> דפי מקליט (חלון צף)</label>
          <button type="button" className="lnk" onClick={onRec}>{recOpen?'סגירת דפי המקליט עכשיו':'פתיחת דפי המקליט עכשיו'}</button>
          <small>נקודת הזמן בהקלטה מוצגת תמיד.</small>
        </div>}
        <div className="pl-title"><input className="title-in" key={work.name} defaultValue={work.name} title="לחיצה לשינוי שם העבודה"
          onBlur={e=>{const v=e.target.value.trim();if(v&&v!==work.name)onRename(v);else e.target.value=work.name;}}
          onKeyDown={e=>{if(e.key==='Enter')e.target.blur();if(e.key==='Escape'){e.target.value=work.name;e.target.blur();}}}/></div>
        <div className="pl-meta">
          {file?<>{file.name} · {mb(file.size)}</>:'אין הקלטה פתוחה'}
          {' · '}{pedal.connected?<span className="ok">פדל מחובר</span>:pedalSupported()?
            <button className="lnk" onClick={onConnectPedal}>חיבור פדל</button>:<span>הפדל עובד רק בכרום או Edge</span>}
          {' · '}<span className={saved.startsWith('נשמר')?'ok':saved.startsWith('השמירה')?'err':''} title="כל שינוי נשמר לבד במסד, שתי שניות אחרי שמפסיקים להקליד">{saved}</span>
        </div>
        <input id="wsAudioIn" type="file" accept="audio/*,video/*" hidden onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)onPickFile(f);}}/>
        <div className="pl-open">
          {!src&&handle&&<button type="button" className="pbtn wide" disabled={changingAudio} onClick={reopen}>לפתוח שוב את "{handle.name}"</button>}
          <button type="button" className="pbtn wide" disabled={changingAudio} onClick={openAudio}>{src||handle||work.meta?.audioName?'החלפת הקלטה':'פתיחת הקלטה'}</button>
          {(src||handle||work.meta?.audioName)&&<button type="button" className="pbtn wide" disabled={changingAudio} onClick={detachRecording} title="ניתוק מהעבודה בלבד, בלי למחוק את התמליל או הקובץ במחשב">ניתוק הקלטה</button>}
        </div>
        {!src?null
          :<><div className="pl-clock" dir="rtl" title="איפה את בהקלטה"><b dir="ltr">{fmtTime(cur,dur>=3600)}</b><span>מתוך <bdi dir="ltr">{fmtTime(dur,dur>=3600)}</bdi></span>{dur?<small dir="ltr">{Math.round(pct)}%</small>:null}</div>
          <div className="pl-btns" dir="rtl">
            {[15,10,5].map(s=><button key={'b'+s} className="pbtn" onClick={()=>jump(-s)} title={'אחורה (ימינה) '+s+' שניות'}><Arrow right/><small>{s}s</small></button>)}
            <button className="pbtn play" onClick={toggle} title="הפעלה ועצירה">{playing?'❚❚':'▶'}</button>
            {[5,10,15].map(s=><button key={'f'+s} className="pbtn" onClick={()=>jump(s)} title={'קדימה (שמאלה) '+s+' שניות'}><Arrow/><small>{s}s</small></button>)}
            <select className="rate" value={String(rate)} onChange={e=>setRate(+e.target.value)} title="מהירות">
              {[0.3,0.4,0.5,0.6,0.7,0.8,0.9,1,1.1,1.2,1.3,1.5,1.75,2].map(v=><option key={v} value={String(v)}>×{v}</option>)}
            </select>
          </div>
          {tools&&<div className="pl-tools" dir="rtl">
            <label title="עוצמת השמע"><span aria-hidden="true">🔊</span>
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={e=>tools.setVolume(+e.target.value)} aria-label="עוצמה"/></label>
            {spkName&&onSpkGain&&<label className="spk-gain" title={'עוצמה נפרדת לדובר הזה בלבד ('+spkName+'). היא נשמרת עם התמליל ומתחלפת לבד בכל מעבר בין דוברים'}>
              <span>{spkName} ×{spkGain.toFixed(1)}</span>
              <input type="range" min={0.5} max={4} step={0.1} value={spkGain} onChange={e=>onSpkGain(+e.target.value)} onDoubleClick={()=>onSpkGain(1)} aria-label={'עוצמה של '+spkName}/></label>}
            {onSolo&&(spkName||solo)&&<span className="tl-grp" title="מאזינים לדובר אחד בלבד, לפי חותמות הזמן של הפסקאות. קולות שמדברים באותו רגע לא ניתנים להפרדה">
              <button type="button" className={'tl'+(solo?' on':'')} onClick={()=>onSolo()} title="רק הדובר הזה (Alt+D). לחיצה נוספת חוזרת לשמוע את כולם">{solo?'🎧 רק '+solo.name+' ✕':'🎧 רק '+spkName}</button>
              {solo&&<select className="rate" value={solo.mode} onChange={e=>onSoloMode(e.target.value)} title="מה לעשות עם שאר הדוברים">{SOLO_MODES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>}
              <button type="button" className="tl" onClick={()=>onTurn(-1)} title="הקטע הקודם של אותו דובר (Alt+M)">⏮ קודם</button>
              <button type="button" className="tl" onClick={()=>onTurn(1)} title="הקטע הבא של אותו דובר (Alt+N)">הבא ⏭</button>
            </span>}
            <button type="button" className={'tl'+(aud.slowOn?' on':'')} onClick={tools.toggleSlow} title={'האטה זמנית בקטע קשה, בלי לשנות את גובה הקול (Alt+S). לחיצה נוספת חוזרת למהירות הרגילה'}>🐢 האטה ×{(aud.slowRate||0.7).toFixed(2).replace(/0$/,'')}</button>
            {aud.slowOn&&onSlowRate&&<label title="כמה להאט"><input type="range" min={0.3} max={0.95} step={0.05} value={aud.slowRate||0.7} onChange={e=>onSlowRate(+e.target.value)} aria-label="מהירות ההאטה"/></label>}
            <select className="rate" value={mode} onChange={e=>tools.setMode(e.target.value)} title="שיפור איכות השמע בדפדפן, בלי לשנות את הקובץ: הגברת דיבור מסננת רעשים נמוכים ומחזקת קטעים שקטים. ניקוי רעשים מוסיף גם הנמכה של הרעש בין המשפטים">
              {MODES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
            <span className="tl-grp" title="חזרה על קטע: מסמנים התחלה וסוף והנגן חוזר עליו">
              <button type="button" className="tl" onClick={tools.setA}>התחלה{tools.loop.a!=null?' '+clock(tools.loop.a):''}</button>
              <button type="button" className="tl" onClick={tools.setB}>סוף{tools.loop.b!=null?' '+clock(tools.loop.b):''}</button>
              <button type="button" className={'tl'+(tools.loop.on?' on':'')} onClick={tools.toggleLoop} disabled={tools.loop.a==null||tools.loop.b==null||tools.loop.b<=tools.loop.a}>↻ לולאה</button>
              {(tools.loop.a!=null||tools.loop.b!=null)&&<button type="button" className="tl" onClick={tools.clearLoop} title="ניקוי הקטע">✕</button>}
            </span>
            <OverlapSplit key={audioRevision} tools={tools} file={file} au={auRef} loop={tools.loop} cur={cur} dur={dur} setErr={setErr}/>
            <details className="eq" title="כוונון ידני של הצליל בדפדפן, בלי לשנות את הקובץ. נשמר עם ההקלטה">
              <summary>🎚 כוונון שמע{(aud.bass||aud.treble||(aud.lvl&&aud.lvl!==1))?' •':''}</summary>
              <div className="eq-box">
                <label><span>בס {aud.bass>0?'+':''}{aud.bass||0}</span><input type="range" min={-12} max={12} step={1} value={aud.bass||0} onChange={e=>tools.setBass(+e.target.value)} onDoubleClick={()=>tools.setBass(0)} aria-label="בס"/></label>
                <label><span>גבוהים {aud.treble>0?'+':''}{aud.treble||0}</span><input type="range" min={-12} max={12} step={1} value={aud.treble||0} onChange={e=>tools.setTreble(+e.target.value)} onDoubleClick={()=>tools.setTreble(0)} aria-label="גבוהים"/></label>
                <label><span>חיזוק ×{(aud.lvl||1).toFixed(1)}</span><input type="range" min={0.5} max={3} step={0.1} value={aud.lvl||1} onChange={e=>tools.setLvl(+e.target.value)} onDoubleClick={()=>tools.setLvl(1)} aria-label="חיזוק"/></label>
                <button type="button" className="tl" onClick={tools.resetEq}>איפוס</button>
              </div>
            </details>
          </div>}
          {tracksUi}</>}
        {src&&(rg||rgOpen)&&<div className="pl-range" style={{margin:'4px 0'}}>
          <RangeInputs compact key={work.id+'|'+JSON.stringify(rgs)} getCur={()=>cur} ranges={rgs} onChange={onRange}/>
          {rg&&<div className="pl-meta" style={{color:'#ffd27a',fontWeight:600}} dir="rtl">⚠ תמלול חלקי: {rgs.length>1?rgs.length+' קטעים. ':''}{rgs.map((r,i)=>(rgs.length>1?'קטע '+(i+1)+': ':'')+clock(r.start)+' עד '+(r.end!=null?clock(r.end):'סוף ההקלטה')).join(' · ')}. מה שמחוץ לקטעים מדולג{rgIdx>=0&&rgs.length>1?' (עכשיו בקטע '+(rgIdx+1)+' מתוך '+rgs.length+')':''}</div>}
        </div>}
        {src&&!rg&&!rgOpen&&<div style={{margin:'2px 0'}}><button type="button" className="lnk" onClick={()=>setRgOpen(true)} title="לתמלל רק קטעים מסוימים מההקלטה">סמן קטעים לתמלול</button></div>}
        {src&&<input className="seek" type="range" min={0} max={dur||0} step={0.1} value={cur} dir="rtl"
          onChange={e=>seekTo(+e.target.value)} style={{'--p':pct+'%'}}/>}

        {children}
        {isVideo&&src&&<div className="pl-meta" style={{margin:'2px 0 6px'}}>
          וידאו: <select value={videoSize} onChange={e=>setVideo({videoSize:e.target.value})} title="גודל החלון"><option value="s">קטן</option><option value="m">בינוני</option><option value="l">גדול</option></select>
          {' '}<button className="lnk" onClick={()=>setVideo({hideVideo:!hideVideo})}>{hideVideo?'להציג את התמונה':'להסתיר את התמונה (הקול ממשיך)'}</button></div>}
        {err&&<div className="pl-err">{err}</div>}
      </div>
  );
}

function PanelBtn({b}){
  return <button type="button" className={'pl-pbtn c-'+b.id+(b.on?' on':'')} onClick={b.toggle} aria-pressed={!!b.on} title={b.tip+(b.free?'':b.on?' (פתוח בצד, לחיצה סוגרת)':' (לחיצה פותחת בצד)')}><span className="pi" aria-hidden="true">{b.icon}</span><span className="pt">{b.label}</span>{b.note?<span className="pn">{b.note}</span>:null}<span className="ps">{b.on?'פתוח':''}</span></button>;
}
