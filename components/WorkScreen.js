'use client';
import {useEffect,useRef,useState,useCallback,useMemo} from 'react';
import {readParas,learnEdits,fmtTime,withCodes,headingOf} from '../lib/doc.js';
import {markTexts} from '../lib/prefix.js';
import {parseLines,tsSeconds} from '../lib/engine.js';
import {CODES,colorOf,codeFor} from '../lib/speakers.js';
import {rangeOf,metaWithRange} from '../lib/range.js';
import {canPick,pickAudio,reopenHandle,loadHandle,saveHandle} from '../lib/audio.js';
import {autoCorrectAtCaret,isTrigger,useAutocorrect} from '../lib/autocorrect.js';
import {typingBeforeKey,typingAfterWord,numbersOnLeave,typingOf,tagsOf,insertTag,endsWithMark,applyNumStyles,undoNumStyles} from '../lib/typing.js';
import {numStylesOf} from '../lib/numbers.js';
import {putDraft,getDraft,delDraft} from '../lib/draft.js';
import {useFindReplace} from './work/FindBar.js';
import {useAcPopup} from './work/AcPopup.js';
import {useTeachPopup} from './work/TeachPopup.js';
import {useNotePopup} from './work/NotePopup.js';
import PlayerBar from './work/PlayerBar.js';
import {SpeakersCard,TimeMarksCard,ReviewCard,TagsCard,VisualCard,FinishCard} from './work/SideCards.js';
import {updateRule} from '../lib/db.js';
import {genderHits} from '../lib/gender.js';
import {kindOf,missingAttendees} from '../lib/names.js';
import {folderOf} from '../lib/folders.js';
import {renumber,cleanHtml,paraOf,spOf,textBefore,textAfter,bodyText,tidyLead,caretToStart,tidyInner,caretAtOffset,setSpeakerOn,setVerified,isVerified} from './work/dom.js';
import {handleTab,handleEnter,handleBackspace} from './work/editorKeys.js';
import PreCheckCard from './work/PreCheck.js';
import {useLastPosition} from './work/useLastPosition.js';
import {useSpeakerOps} from './work/useSpeakerOps.js';
import {useApplyPlans} from './work/useApplyPlans.js';
import MeetingDetails from './work/MeetingDetails.js';
import SmartRedo,{defaultPeople,peopleForApply,manualPins,tnameOf} from './work/SmartRedo.js';
import {runSmartLines} from '../lib/smartSpeakers.js';
import {habitsForPrompt} from '../lib/speakerLearn.js';
import ApplyRules from './work/ApplyRules.js';
import NameSpeaker from './work/NameSpeaker.js';
import FixSpeakerRun from './work/FixSpeakerRun.js';
import {useVoiceSample} from './work/useVoiceSample.js';
import {pickSamples,pinFromLine,pinFromTime,okSample,sampleStillValid} from '../lib/voiceSample.js';
import SectionsPanel from './work/SectionsPanel.js';
import {listSections,sectionOf,headingText,resequence} from '../lib/sections.js';
import {findIssues} from '../lib/precheck.js';
import {loadDict,isWord,addOkWords} from '../lib/hebDict.js';
import {isVideoFile,visualOf,formatVisual,insertAfterIndex} from '../lib/visual.js';
import {onPedal,onPedalStatus,autoConnectPedal,connectPedal,DEFAULT_PLAYER} from '../lib/pedal.js';

const MARK_SEL='mark.lrn-a,mark.lrn-f,mark.kw,mark.gen';
export default function WorkScreen({work,rules,settings,setSettings,refreshRules,audioFile,onSave,goReview,goExport}){
  const ed=useRef(null),au=useRef(null);
  const P={...DEFAULT_PLAYER,...(settings.player||{})};
  const Pref=useRef(P);Pref.current=P;
  const [speakers,setSpeakers]=useState(()=>withCodes(work.speakers||[]));
  const spRef=useRef(speakers);spRef.current=speakers;
  const [counts,setCounts]=useState({});const [verCounts,setVerCounts]=useState({});
  const [src,setSrc]=useState(null);
  const [file,setFile]=useState(null);
  const [noPic,setNoPic]=useState(false);   // קובץ וידאו בלי תמונה (למשל mp4 של קול בלבד): מנגנים בלי חלון וידאו
  const [vnote,setVnote]=useState(null);       // {t, resume}: הערה חזותית פתוחה, והזמן שבו נלחץ הקיצור
  const [vkey,setVkey]=useState(0);
  const [handle,setHandle]=useState(null);
  const [playing,setPlaying]=useState(false);
  const [cur,setCur]=useState(0);
  const [dur,setDur]=useState(work.meta&&work.meta.duration||0);
  const [pedal,setPedal]=useState({connected:false});
  const [saved,setSaved]=useState('נשמר');
  const [nav,setNav]=useState({cur:-1,count:0,info:null});
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState('');
  // צורת מספר שנלמדה עכשיו (סעיף 3): {word,n,undo}
  const [styleNote,setStyleNote]=useState(null);
  const editedChk=useRef(new WeakSet());
  const saveT=useRef(null),lastType=useRef(0),nowP=useRef(null),timesCache=useRef(null);

  /* ---------- שמירה ---------- */
  /* כל שמירה נכתבת קודם לגיבוי מקומי בדפדפן, ורק אז לענן. אם הענן נכשל (אינטרנט, סגירת חלון),
     הגיבוי נשאר, השמירה מנסה שוב לבד, ובפתיחה הבאה מוצע לשחזר. כך שום הקלדה לא הולכת לאיבוד */
  const draftKey='timlul-draft-'+work.id;
  const edEl=useRef(null),seq=useRef(0),unsaved=useRef(false),retryT=useRef(null);
  const flush=useCallback(()=>{
    clearTimeout(saveT.current);saveT.current=null;clearTimeout(retryT.current);
    const el=ed.current||edEl.current;if(!el)return;
    const html=cleanHtml(el.innerHTML),my=++seq.current;
    const wrote=putDraft(draftKey,{html,speakers:spRef.current,at:Date.now()});
    unsaved.current=true;setSaved('שומרת...');
    onSave({html,speakers:spRef.current}).then(()=>{
      if(my!==seq.current)return;
      unsaved.current=false;wrote.then(()=>{if(my===seq.current)delDraft(draftKey);});
      setSaved('נשמר בענן '+new Date().toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'}));
    }).catch(e=>{
      if(my!==seq.current)return;
      setSaved('לא נשמר בענן ('+e.message+'). שמור במחשב, מנסה שוב...');
      retryT.current=setTimeout(()=>{if(my===seq.current)flush();},15000);
    });
  // eslint-disable-next-line
  },[onSave,draftKey]);
  const dirty=useCallback(()=>{
    unsaved.current=true;timesCache.current=null;setSaved('שומרת...');
    clearTimeout(saveT.current);saveT.current=setTimeout(flush,2000);
    clearTimeout(headT.current);headT.current=setTimeout(()=>refreshHeads(),700);
  },[flush]);
  const recount=useCallback(()=>{
    const c={};ed.current&&ed.current.querySelectorAll('b.sp').forEach(b=>{const n=b.textContent.replace(/:\s*$/,'');c[n]=(c[n]||0)+1;});
    setCounts(c);
    const vc={};ed.current&&ed.current.querySelectorAll('p[data-spver]').forEach(p=>{const b=p.querySelector('b.sp');if(!b)return;const n=b.textContent.replace(/:\s*$/,'');vc[n]=(vc[n]||0)+1;});setVerCounts(vc);refreshHeads();
  },[]);
  // סעיפי הישיבה לפאנל: נקראים מהעורך אחרי כל שינוי מבני, ובדיחוי אחרי הקלדה (כותרת שנערכה)
  const [heads,setHeads]=useState([]);const [activeHead,setActiveHead]=useState(null);
  const headT=useRef(null),actT=useRef(null);
  function refreshHeads(){if(!ed.current)return;setHeads(listSections(ed.current));pickActive();}
  function pickActive(){
    clearTimeout(actT.current);
    actT.current=setTimeout(()=>{
      const r=lastCaret.current;if(!ed.current||!r||!ed.current.contains(r.startContainer))return;
      setActiveHead(sectionOf(ed.current,paraOf(r.startContainer,ed.current)));
    },250);
  }

  /* ---------- טעינה ---------- */
  // גיבוי מקומי שלא הגיע לענן: מציעים לשחזר
  const [draft,setDraft]=useState(null);
  useEffect(()=>{
    ed.current.innerHTML=work.html||'';edEl.current=ed.current;
    // תיקון לעבודות קיימות: "סעיף 1" שנוסף בטעות כדובר חוזר להיות טקסט ("סעיף 1: ..."), והוא יוצא מרשימת הדוברים
    {
      const bad=spRef.current.filter(x=>/^(?:סעיף|החלטה)(?:\s|$)/.test(x.name||''));
      if(bad.length){
        ed.current.querySelectorAll('p').forEach(p=>{
          const b=spOf(p);if(!b)return;const nm=b.textContent.replace(/:\s*$/,'');
          if(!bad.some(x=>x.name===nm))return;
          b.replaceWith(document.createTextNode(nm+': '));p.normalize();
          p.firstChild.data=p.firstChild.data.replace(/^(.*?:)\s+/,'$1 ');
          const h=headingOf(p.textContent);
          if(h&&!p.querySelector('span.tm,mark')){p.textContent=h.lvl===1&&h.n!=null?h.n+'. '+h.title:h.title;p.classList.add('h'+h.lvl);}
        });
        spRef.current=spRef.current.filter(x=>!bad.includes(x));setSpeakers(spRef.current);
        setTimeout(()=>flush(),0);
      }
    }
    renumber(ed.current);
    let rnf=0;const mo=new MutationObserver(()=>{if(!rnf)rnf=requestAnimationFrame(()=>{rnf=0;renumber(ed.current||edEl.current);});});
    mo.observe(ed.current,{childList:true});
    const loaded=cleanHtml(ed.current.innerHTML);
    getDraft(draftKey).then(d=>{if(d&&d.html&&d.html!==loaded)setDraft(d);else if(d)delDraft(draftKey);});
    recount();updateNav(-1);listMarks();restorePos();
    // מילה עברית תקינה שסומנה כחשודה רק בגלל כלל כללי (בלי ההקשר שבו תיקנת אותה): הסימון יורד
    addOkWords(settings.okWords);
    loadDict().then(()=>{
      if(!ed.current)return;
      const bad=[...ed.current.querySelectorAll('mark.lrn-f')].filter(m=>!m.dataset.ctx&&!/\s/.test(m.textContent.trim())&&isWord(m.textContent)===true);
      if(!bad.length)return;
      bad.forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));
      ed.current.normalize();recount();listMarks();setTimeout(()=>flush(),0);
    });
    autoConnectPedal();
    if(audioFile)loadFile(audioFile);
    else loadHandle(work.id).then(async h=>{
      if(!h)return;setHandle(h);
      try{if(await h.queryPermission({mode:'read'})==='granted')loadFile(await h.getFile());}catch(e){}
    });
    const off=onPedalStatus(setPedal);
    const flushOnHide=()=>{savePos(true,true);if(saveT.current)flush();};
    // מעבר לחלון אחר או למחשב אחר: שומרים מיד, כדי שהמחשב השני יקבל את הגרסה האחרונה
    const onVis=()=>{if(document.visibilityState==='hidden')flushOnHide();};
    const saveNow=()=>{savePos(true,true);flush();};
    window.addEventListener('timlul-save',saveNow);
    // סגירת החלון כשיש שינוי שלא הגיע לענן: שומרים, והדפדפן שואל לפני שסוגרים
    const onLeave=e=>{if(saveT.current)flush();if(unsaved.current){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',onLeave);
    window.addEventListener('pagehide',flushOnHide);document.addEventListener('visibilitychange',onVis);window.addEventListener('blur',flushOnHide);
    return ()=>{off();mo.disconnect();cancelAnimationFrame(rnf);window.removeEventListener('beforeunload',onLeave);window.removeEventListener('pagehide',flushOnHide);window.removeEventListener('timlul-save',saveNow);document.removeEventListener('visibilitychange',onVis);window.removeEventListener('blur',flushOnHide);savePos(true,true);if(saveT.current)flush();};
    // eslint-disable-next-line
  },[work.id]);
  useEffect(()=>()=>{if(src)URL.revokeObjectURL(src);},[src]);

  // שם קובץ הקול ואורך ההקלטה נשמרים בעבודה לבד, לייצוא
  function audioMeta(d){
    const m=work.meta||{};
    if(!file||(m.audioName===file.name&&m.fLen))return;
    onSave({meta:{...m,audioName:file.name,audioSize:file.size,duration:d,fLen:fmtTime(d,true)}}).catch(()=>{});
  }
  function loadFile(f){
    setFile(f);setNoPic(false);setSrc(URL.createObjectURL(f));setErr('');
  }
  async function openAudio(){
    try{
      if(canPick()){const r=await pickAudio();await saveHandle(work.id,r.handle);setHandle(r.handle);loadFile(r.file);}
      else document.getElementById('wsAudioIn').click();
    }catch(e){if(e.name!=='AbortError')setErr(e.message);}
  }
  async function reopen(){
    try{const f=await reopenHandle(handle);if(f)loadFile(f);else setErr('הדפדפן לא אישר את הגישה לקובץ. אפשר לפתוח אותו מחדש.');}
    catch(e){setErr('הקובץ לא נמצא במקום שבו היה. צריך לפתוח אותו מחדש.');setHandle(null);}
  }

  /* ---------- המקום האחרון: הקלטה וסמן, לכל עבודה (בענן, וגם במחשב הזה למקרה שהחלון נסגר) ---------- */
  const lastCaret=useRef(null);
  const {lpKey,here,audioRestored,track,posOut,lastPosOf,savePos,restorePos,workR}=useLastPosition({ed,au,work,onSave,setMsg,focusPct:()=>focusPct(),toLine:(...a)=>toLine(...a)});
  useEffect(()=>{
    const onSel=()=>{const g=getSelection();if(ed.current&&g.rangeCount&&ed.current.contains(g.anchorNode)){track();lastCaret.current=g.getRangeAt(0).cloneRange();pickActive();selRange.current=g.isCollapsed?null:g.getRangeAt(0).cloneRange();}};
    document.addEventListener('selectionchange',onSel);
    // שמירה במחשב הזה כל כמה שניות, למקרה שהחלון נסגר פתאום
    const iv=setInterval(()=>{if(here.current)try{localStorage.setItem(lpKey,JSON.stringify({...posOut(here.current),at:Date.now()}));}catch(e){}},5000);
    return()=>{document.removeEventListener('selectionchange',onSel);clearInterval(iv);};
    // eslint-disable-next-line
  },[work.id]);

  /* ---------- נגן ---------- */
  const a=()=>au.current;
  const play=()=>{const x=a();if(x&&x.src)x.play().catch(()=>{});};
  const pause=()=>{const x=a();if(!x||x.paused)return;x.pause();x.currentTime=Math.max(0,x.currentTime-(+Pref.current.backOnPause||0));};
  const toggle=()=>{const x=a();if(!x||!x.src)return;if(x.paused){const r=rangeNow();if(r&&(x.currentTime<r.start||(r.end!=null&&x.currentTime>=r.end-0.05)))x.currentTime=r.start;}x.paused?play():pause();};
  // תמלול חלקי: ההשמעה נשארת בין תחילת הטווח לסופו
  const rangeNow=()=>rangeOf(workR.current.meta);
  const clampT=t=>{const r=rangeNow();if(!r)return Math.max(0,t);const x=a(),lim=r.end!=null?r.end:(x&&x.duration)||1e9;return Math.max(r.start,Math.min(lim,t));};
  const jump=s=>{const x=a();if(x&&x.src)x.currentTime=clampT(Math.min(x.duration||1e9,x.currentTime+s));};
  const seekTo=t=>{const x=a();if(x&&x.src&&t!=null)x.currentTime=clampT(t);};
  const setRange=(sv,ev)=>{const nm=metaWithRange(workR.current.meta,sv,ev);if(!nm)return;onSave({meta:nm}).catch(()=>{});
    const r=rangeOf(nm),x=a();if(r&&x&&x.src&&(x.currentTime<r.start||(r.end!=null&&x.currentTime>=r.end)))x.currentTime=r.start;};

  // פדל: לחיצה על רגל קדימה/אחורה קופצת, ורגל לחוצה ממשיכה לקפוץ
  useEffect(()=>{
    const rep={};
    const off=onPedal(({type,bit})=>{
      const act=(Pref.current.pedalMap||{})[bit];
      if(!act||act==='none')return;
      if(act==='play'){
        if(Pref.current.playMode==='hold'){type==='down'?play():pause();}
        else if(type==='down')toggle();
        return;
      }
      const step=(+Pref.current.pedalStep||3)*(act==='back'?-1:1);
      if(type==='down'){jump(step);clearInterval(rep[bit]);rep[bit]=setInterval(()=>jump(step),+Pref.current.repeatMs||400);}
      else{clearInterval(rep[bit]);}
    });
    return ()=>{off();Object.values(rep).forEach(clearInterval);};
    // eslint-disable-next-line
  },[]);
  // מקשים במקום פדל (למשל אם תוכנת הפדל ממפה אותו למקשים)
  useEffect(()=>{
    const h=e=>{
      const k=Pref.current.keys||{};
      if(e.key===k.play){e.preventDefault();toggle();}
      else if(e.key===k.back){e.preventDefault();jump(-(+Pref.current.pedalStep||3));}
      else if(e.key===k.fwd){e.preventDefault();jump(+Pref.current.pedalStep||3);}
    };
    window.addEventListener('keydown',h);return ()=>window.removeEventListener('keydown',h);
    // eslint-disable-next-line
  },[]);
  useEffect(()=>{if(a())a().playbackRate=+P.rate||1;},[P.rate,src]);

  /* ---------- סנכרון בין הטקסט להקלטה ---------- */
  // זמן לכל פסקה. פסקה בלי חותמת (למשל אחרי פיצול) מקבלת זמן משוער בין השכנות
  function times(){
    if(timesCache.current)return timesCache.current;
    const ps=[...ed.current.querySelectorAll('p')];
    const ts=ps.map(p=>p.dataset.t!=null&&p.dataset.t!==''?+p.dataset.t:null);
    const end=a()&&a().duration||dur||null;
    for(let i=0;i<ts.length;i++){
      if(ts[i]!=null)continue;
      let j=i;while(j<ts.length&&ts[j]==null)j++;
      const t0=i?ts[i-1]:0,t1=j<ts.length?ts[j]:(end||t0);
      for(let k=i;k<j;k++)ts[k]=t0+(t1-t0)*(k-i+1)/(j-i+1);
      i=j;
    }
    return (timesCache.current={ps,ts,end});
  }
  function onTime(){
    const x=a();if(!x)return;setCur(x.currentTime);
    {const r=rangeNow();if(r&&!x.paused&&r.end!=null&&x.currentTime>=r.end){x.pause();x.currentTime=r.end;setMsg('ההשמעה נעצרה בסוף הטווח שהוגדר לתמלול');}}
    if(audioRestored.current&&here.current)here.current.t=+x.currentTime.toFixed(1);
    const {ps,ts}=times();
    let i=-1;for(let k=0;k<ts.length;k++){if(ts[k]<=x.currentTime+0.05)i=k;else break;}
    const p=ps[i]||null;
    if(p!==nowP.current){
      const old=nowP.current;
      // השמעה עברה בטבעיות מפסקה צהובה (לבדיקת דובר) לפסקה הבאה בלי שנגעת בה: הדובר והטקסט אושרו, הסימון יורד
      if(old&&old.dataset.spchk&&!x.paused&&ps[ps.indexOf(old)+1]===p&&!editedChk.current.has(old)){
        old.removeAttribute('data-spchk');old.removeAttribute('title');dirty();
      }
      if(nowP.current)nowP.current.classList.remove('now');
      if(p){
        p.classList.add('now');
        if(Pref.current.autoScroll&&Date.now()-lastType.current>4000){
          const r=p.getBoundingClientRect(),box=ed.current.getBoundingClientRect();
          // אם הסמן בתוך הפסקה שמושמעת, השורה של הסמן היא שעומדת על הקו (ולא ראש הפסקה)
          const sel=getSelection();const inP=sel.rangeCount&&p.contains(sel.anchorNode);
          if(focusPct()){const y=inP?caretY():null;toLine(y!=null?y:r.top,true);}
          else if(r.top<box.top||r.bottom>box.bottom)p.scrollIntoView({block:'center',behavior:'smooth'});
        }
      }
      nowP.current=p;
    }
  }
  // הזמן של נקודה בתוך פסקה, לפי החלק היחסי של הטקסט
  // חותמות הזמן של כל השורות בפלט המקורי. כשכמה שורות אוחדו לפסקה אחת, הן נותנות נקודות עיגון בתוכה
  const rawSegs=useRef(null);
  function segs(){
    if(rawSegs.current)return rawSegs.current;
    const raw=work.raw||'';const times=raw.split('\n').map(tsSeconds);
    return (rawSegs.current=parseLines(raw,times).filter(l=>l.t!=null).map(l=>({t:l.t,len:(l.content||'').length+1})));
  }
  function timeAt(p,container,offset){
    const {ps,ts,end}=times();const i=ps.indexOf(p);if(i<0)return null;
    const t0=ts[i],t1=i+1<ts.length?ts[i+1]:(end||t0+10);
    if(container==null)return t0;
    const all=bodyText(p).length||1,f=Math.min(1,textBefore(p,container,offset).length/all);
    // נקודות עיגון: השורות המקוריות שהתחילו בתוך הפסקה, לפי היחס של האורך שלהן
    const inP=segs().filter(x=>x.t>=t0&&x.t<t1);
    if(inP.length>1){
      const tot=inP.reduce((a,x)=>a+x.len,0);let acc=0;
      const pts=inP.map(x=>{const r=acc/tot;acc+=x.len;return [r,x.t];});pts.push([1,t1]);
      if(pts[0][0]>0||pts[0][1]!==t0)pts.unshift([0,t0]);
      for(let k=0;k<pts.length-1;k++){const [r0,a0]=pts[k],[r1,a1]=pts[k+1];
        if(f>=r0&&f<=r1)return a0+(a1-a0)*(r1>r0?(f-r0)/(r1-r0):0);}
    }
    return t0+(t1-t0)*f;
  }

  /* ---------- עריכה: ב+Tab, Enter, Backspace ---------- */
  // זמן לפסקה חדשה: המקום בהקלטה, אם הוא בתוך הפסקה. אחרת הערכה לפי מיקום הטקסט
  function newParaTime(p,container,offset){
    const {ps,ts,end}=times();const i=ps.indexOf(p);
    const t0=ts[i],t1=i+1<ts.length?ts[i+1]:(end||1e9);
    const now=src&&a()?a().currentTime:null;
    if(now!=null&&now>t0&&now<t1)return Math.round(now*10)/10;
    // תמלול מההתחלה: אין טקסט להעריך ממנו, אז הזמן הוא המקום בהקלטה (לא לפני הפסקה הקודמת)
    if(now!=null&&workR.current.meta&&workR.current.meta.scratch)return Math.round(Math.max(now,t0||0)*10)/10;
    const t=timeAt(p,container,offset);return t!=null?Math.round(t*10)/10:null;
  }
  function splitAt(p,container,offset){
    const t=newParaTime(p,container,offset);
    const r=document.createRange();r.setStart(container,offset);r.setEnd(p,p.childNodes.length);
    const frag=r.extractContents();
    const np=document.createElement('p');np.appendChild(frag);
    const stray=np.querySelector('b.sp');if(stray)stray.remove();
    if(t!=null)np.dataset.t=String(t);
    p.after(np);tidyLead(np);
    // פסקה ריקה צריכה <br> כדי שהסמן ייכנס אליה
    if(!np.textContent)np.appendChild(document.createElement('br'));
    return np;
  }
  function applyCode(sp,p,container,offset){
    const before=textBefore(p,container,offset);
    let target=p;
    if(before.trim())target=splitAt(p,container,offset);
    setSpeakerOn(target,sp,true);caretToStart(target);
    recount();dirty();
  }
  const lastTab=useRef(0);
  // אחרי מעבר לפסקה (חצים, לחיצה), אות ו-Tab מחליפים את הדובר של הפסקה הזו, בלי לפצל אותה, גם אם הסמן לא בתחילתה
  const navSnap=useRef(null);
  const snapNav=()=>setTimeout(()=>{
    const sel=getSelection();if(!sel.rangeCount||!ed.current)return;
    const p=paraOf(sel.getRangeAt(0).startContainer,ed.current);
    navSnap.current=p?{p,text:p.textContent}:null;
  },0);
  // המשך של אותו דובר מתחילת הטקסט (מיד אחרי השם) היה משאיר שם דובר בשורה ריקה מעל הטקסט, ולכן לא עושים כלום
  const atTextStart=(p,container,offset)=>!!spOf(p)&&!textBefore(p,container,offset).replace(/[\s\u00a0]/g,'')&&!!textAfter(p,container,offset).trim();
  function splitCont(p,container,offset){
    if(atTextStart(p,container,offset))return;
    const np=splitAt(p,container,offset);caretToStart(np);recount();dirty();
  }
  function onKeyDown(e){
    lastType.current=Date.now();
    if(e.key==='F9'){e.preventDefault();askName();return;}
    if(e.key==='F10'){e.preventDefault();openFix();return;}
    if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey)numbersOnLeave(e,typingOf(settings));
    if(/^Arrow(Up|Down)$/.test(e.key)&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey){
      // מעבר בחץ לפסקה אחרת: הסמן נוחת בתחילת הפסקה (ליד הדובר), לא בסוף השורה. בתוך פסקה ארוכה החצים זזים כרגיל
      const sel0=getSelection();const from=sel0.rangeCount?paraOf(sel0.getRangeAt(0).startContainer,ed.current):null;
      setTimeout(()=>{
        const sel=getSelection();if(!sel.rangeCount||!ed.current)return;
        const p=paraOf(sel.getRangeAt(0).startContainer,ed.current);
        if(p&&p!==from){caretToStart(p);followCaret();}
        navSnap.current=p?{p,text:p.textContent}:null;
      },0);
    }else if(/^(Arrow(Up|Down)|Page(Up|Down))$/.test(e.key))snapNav();
    if(e.key==='F7'){e.preventDefault();openVisual();return;}
    if(e.key==='F9'||(e.altKey&&!e.ctrlKey&&e.code==='Digit0')){e.preventDefault();note.start();return;}
    // Ctrl+4 (או F8): הוספת ערך להחלפה האוטומטית מהמילה שלפני הסמן
    if(e.key==='F8'||(e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.code==='Digit4')){e.preventDefault();acPop.start();return;}
    if(e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.code==='Digit5'){e.preventDefault();teach.start();return;}
    // Alt+1..9: תגית לפי המספר שלה ברשימה
    if(e.altKey&&!e.ctrlKey&&/^Digit[1-9]$/.test(e.code)){const t=allTags[+e.code.slice(5)-1];if(t){e.preventDefault();insertTag(t,tags.block.includes(t));recount();dirty();}return;}
    const tr=typingOf(settings);
    if(typingBeforeKey(e,tr))return;
    if(isTrigger(e)){if(settings.autocorrectOn!==false)autoCorrectAtCaret(ac.map);typingAfterWord(e,tr,learnStyle);}
    const sel=getSelection();if(!sel.rangeCount)return;
    const r=sel.getRangeAt(0);
    const p=paraOf(r.startContainer,ed.current);
    const kctx={ed,spRef,setSpeakers,navSnap,lastTab,recount,dirty,setMsg,splitAt,splitCont,applyCode,atTextStart,tr};
    if(e.key==='Tab'){handleTab(kctx,e,sel,r,p);return;}
    if(e.key==='Enter'&&p){handleEnter(kctx,e,sel,r,p);return;}
    if(e.key==='Backspace'&&p&&r.collapsed)handleBackspace(kctx,e,sel,r,p);
  }
  // הדבקה: תמיד כטקסט נקי (בלי צבעים וגופנים מוורד או מאתרים). כמה שורות נכנסות כפסקאות
  function onPaste(e){
    const t=e.clipboardData&&e.clipboardData.getData('text/plain');
    if(t==null)return;
    e.preventDefault();
    const clean=t.replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').replace(/^\n+|\n+$/g,'').replace(/\n{2,}/g,'\n');
    if(!clean)return;
    document.execCommand('insertText',false,clean);
    recount();dirty();
  }
  function onMouseDown(e){
    numbersOnLeave(e,typingOf(settings));
    const p=paraOf(e.target,ed.current);if(!p)return;
    // לחיצה ימנית, Shift או לחיצה כפולה: בחירה רגילה של טקסט (להעתקה), בלי קפיצות
    if(e.button!==0||e.shiftKey||e.detail>1)return;
    const box=p.getBoundingClientRect();
    // לחיצה על מספר השורה מקפיצה את ההקלטה לתחילת הפסקה
    if(e.clientX>box.right-44){e.preventDefault();seekTo(timeAt(p));if(a()&&a().paused)play();return;}
    // לחיצה על שם הדובר (או בעמודה שלו): הסמן עובר לתחילת הפסקה, כדי להקליד אות ו-Tab
    // רק על השם עצמו או בעמודה שלו, לא על הטקסט, כדי שאפשר יהיה לגרור ולסמן מתחילת השורה
    const spB=p.querySelector('b.sp');
    if(e.target.closest&&e.target.closest('b.sp')||(spB&&e.clientX>=spB.getBoundingClientRect().left-2)){
      e.preventDefault();ed.current.focus({preventScroll:true});caretToStart(p);navSnap.current={p,text:p.textContent};return;
    }
  }
  function onClick(e){
    {const sel=getSelection();const p=sel.rangeCount&&sel.isCollapsed?paraOf(sel.getRangeAt(0).startContainer,ed.current):null;navSnap.current=p?{p,text:p.textContent}:null;}
    if(e.target.classList&&e.target.classList.contains('tm')){seekTo(Math.max(0,(+e.target.dataset.s||0)-1));return;}
    // Ctrl/Alt ולחיצה תמיד מקפיצים. לחיצה רגילה, לפי ההגדרה: גם כשההקלטה עצורה, או תמיד
    const cs=P.clickSeek||'ctrl';
    const plain=cs==='always'||(cs==='paused'&&a()&&a().paused);
    if(!(e.altKey||e.ctrlKey||e.metaKey||(plain&&src)))return;
    const sel=getSelection();if(!sel.rangeCount)return;
    const r=sel.getRangeAt(0);const p=paraOf(r.startContainer,ed.current);
    if(p)seekTo(timeAt(p,r.startContainer,r.startOffset));
  }
  /* ---------- קו כתיבה: השורה שמקלידים בה נשארת בגובה קבוע במסך ---------- */
  const pageRef=useRef(null);
  const focusPct=()=>{const v=Pref.current.focusLine;return v==null?40:+v||0;};
  // גוללת כך שנקודה (y במסך) תעמוד על הקו
  function toLine(y,smooth){
    const pg=pageRef.current;if(!pg)return;
    const box=pg.getBoundingClientRect();
    const d=y-(box.top+box.height*focusPct()/100);
    if(Math.abs(d)<8)return;
    pg.scrollBy({top:d,behavior:smooth?'smooth':'auto'});
  }
  function caretY(){
    const sel=getSelection();if(!sel.rangeCount||!ed.current.contains(sel.anchorNode))return null;
    const r=sel.getRangeAt(0).cloneRange();r.collapse(true);
    let rc=[...r.getClientRects()].pop();
    if(rc&&rc.height)return rc.top;
    // סמן אחרי רווח בסוף שורה לא תמיד מחזיר מיקום: מודדים את התו שלפניו או שאחריו
    const n=r.startContainer,o=r.startOffset;
    if(n.nodeType===3){
      const q=document.createRange();
      if(o>0){q.setStart(n,o-1);q.setEnd(n,o);rc=[...q.getClientRects()].pop();if(rc&&rc.height)return rc.top;}
      if(o<n.length){q.setStart(n,o);q.setEnd(n,o+1);rc=q.getClientRects()[0];if(rc&&rc.height)return rc.top;}
    }
    // פסקה ריקה או אלמנט: לפי האלמנט שלפני הסמן
    if(n.nodeType===1){const c=n.childNodes[Math.max(0,o-1)];if(c&&c.getBoundingClientRect){rc=c.getBoundingClientRect();if(rc.height)return rc.top;}}
    const p=paraOf(r.startContainer,ed.current);return p?p.getBoundingClientRect().top:null;
  }
  const followCaret=()=>{if(!focusPct())return;requestAnimationFrame(()=>{const y=caretY();if(y!=null)toLine(y,false);});};
  const [lineDrag,setLineDrag]=useState(null);
  // רוחב הפאנל הצדדי: גוררים את הקצה שלו
  const [sideDrag,setSideDrag]=useState(null);
  const sideW=sideDrag??(+P.sideW||300);
  function dragSide(e){
    e.preventDefault();
    const left=e.currentTarget.parentNode.getBoundingClientRect().left;
    const w=x=>Math.max(240,Math.min(700,Math.round(x-left)));
    const mv=ev=>setSideDrag(w(ev.clientX));
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);setSideDrag(null);
      setSettings({player:{...(settings.player||{}),sideW:w(ev.clientX)}});};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);
  }
  function dragLine(e){
    e.preventDefault();
    const pg=pageRef.current;const box=pg.getBoundingClientRect();
    const mv=ev=>setLineDrag(Math.max(5,Math.min(85,Math.round((ev.clientY-box.top)/box.height*100))));
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);
      const v=Math.max(5,Math.min(85,Math.round((ev.clientY-box.top)/box.height*100)));setLineDrag(null);
      setSettings({player:{...(settings.player||{}),focusLine:v}});};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);
  }

  /* ---------- נקודות זמן: [[ בתמליל ---------- */
  // הסימן הוא תג ריק (השעה מוצגת ב-CSS), ולכן לא נכנס לייצוא ולא ללמידה
  const [tms,setTms]=useState([]);
  const tmCount=useRef(0);
  const listMarks=useCallback(()=>{
    if(!ed.current)return;
    const ps=[...ed.current.querySelectorAll('p')];
    const all=[...ed.current.querySelectorAll('span.tm')];tmCount.current=all.length;
    setTms(all.map(m=>{
      const p=paraOf(m,ed.current);
      const r=document.createRange();r.setStart(p,0);r.setEndBefore(m);
      const before=r.toString().slice(-40).replace(/^[^:]*:/,'');
      return {el:m,t:+m.dataset.s,line:ps.indexOf(p)+1,before};
    }));
  },[]);
  function insertTimeMark(){
    const sel=getSelection();if(!sel.rangeCount)return false;
    const r=sel.getRangeAt(0);const n=r.startContainer,o=r.startOffset;
    if(n.nodeType!==3||o<2)return false;
    const two=n.data.slice(o-2,o);if(two!=='[['&&two!==']]')return false;
    const p=paraOf(n,ed.current);if(!p)return false;
    const x=a();
    let t=x&&x.src?x.currentTime:null;
    n.deleteData(o-2,2);
    if(t==null)t=timeAt(p,n,o-2);
    if(t==null)t=0;
    const m=document.createElement('span');m.className='tm';m.contentEditable='false';
    m.dataset.s=t.toFixed(1);m.dataset.l=fmtTime(t,true);m.title='נקודת זמן '+fmtTime(t,true)+'. לחיצה מקפיצה את ההקלטה לכאן';
    const rr=document.createRange();rr.setStart(n,o-2);rr.insertNode(m);
    const c=document.createRange();c.setStartAfter(m);c.collapse(true);sel.removeAllRanges();sel.addRange(c);
    listMarks();
    if(!(x&&x.src))setMsg('אין הקלטה פתוחה, אז הזמן של נקודת הזמן משוער לפי חותמות הזמן של התמליל.');
    return true;
  }
  function goMark(m){
    m.el.scrollIntoView({block:'center',behavior:'smooth'});
    seekTo(Math.max(0,m.t-1));
    const p=paraOf(m.el,ed.current);if(p){p.classList.add('flash');setTimeout(()=>p.classList.remove('flash'),900);}
  }
  function delMark(m){m.el.remove();listMarks();dirty();}

  // עצירה בהקלדה: מספר במילים שנשאר בסוף ("שלושים") מומר אחרי שתי שניות וחצי. אם ממשיכים "ושתיים", זה מתחבר ל-32
  const idleNum=useRef(null);
  function armIdleNum(){
    clearTimeout(idleNum.current);
    idleNum.current=setTimeout(()=>{const s=getSelection();if(ed.current&&s.rangeCount&&s.isCollapsed&&ed.current.contains(s.anchorNode))numbersOnLeave({type:'idle'},typingOf(settings));},2500);
  }
  useEffect(()=>()=>clearTimeout(idleNum.current),[]);
  function onInput(){{const sl=getSelection(),n=sl&&sl.anchorNode,pp=n&&(n.nodeType===1?n:n.parentElement)&&(n.nodeType===1?n:n.parentElement).closest('p');if(pp&&pp.dataset.spchk)editedChk.current.add(pp);}find.onEditorInput();lastType.current=Date.now();armIdleNum();if(insertTimeMark())dirty();else if(ed.current.querySelectorAll('span.tm').length!==tmCount.current)listMarks();followCaret();
    if(!ed.current.querySelector('p')&&ed.current.textContent){const p=document.createElement('p');while(ed.current.firstChild)p.appendChild(ed.current.firstChild);ed.current.appendChild(p);}
    dirty();}

  /* ---------- החלפה אוטומטית: הוספה בלי לצאת מהמסך ---------- */
  const ac=useAutocorrect();
  /* ---------- חיפוש והחלפה (Ctrl+H): components/work/FindBar.js ---------- */
  const find=useFindReplace({ed,dirty,recount});
  const acPop=useAcPopup({ed,ac,setMsg,pageRef});
  // ללמד את המערכת (Ctrl+5): "צריך להיות..." או "המילה תקינה"
  // אחרי תיקון: ההקלטה קופצת למקום של הסמן בטקסט (רק כשהיא עצורה, כדי לא להפריע להשמעה)
  function syncAudioToCaret(){
    timesCache.current=null;
    const x=a();if(!x||!x.src||!x.paused)return;
    const sel=getSelection();if(!sel.rangeCount)return;
    const r=sel.getRangeAt(0);const p=paraOf(r.startContainer,ed.current);
    if(!p)return;const t=timeAt(p,r.startContainer,r.startOffset);
    if(t!=null)seekTo(Math.max(0,t-1));
  }
  const note=useNotePopup({ed,settings,setSettings,setMsg,dirty:()=>dirty(),recount:()=>recount(),pageRef});
  const teach=useTeachPopup({ed,rules,settings,setSettings,refreshRules,setMsg,dirty:()=>dirty(),recount:()=>recount(),pageRef,onDone:syncAudioToCaret,onVerbs:()=>openVerbs(true),
    onUndoPoint:()=>{rulesUndo.current=ed.current.innerHTML;setCanUndoRules(true);}});

  const kind=kindOf(settings,work);
  // רשימת המשתתפים של הדיון הזה בלבד (שם מלא ותפקיד בישיבה). דוברים מהדיון הקודם בתיקייה לא נכנסים לבד
  const roster=useMemo(()=>{const out=[],seen=new Set();
    ((work.meta&&work.meta.client)||[]).forEach(c=>{const n=(c.name||'').trim();if(n&&!seen.has(n)){seen.add(n);out.push(c);}});
    return out;},[work.meta,settings.folders]);
  const {canUndoSp, snapSp, undoSp, renameSpeaker, swapSpeaker, setCode, selRange, spAction, setFull}=useSpeakerOps({ed,speakers,setSpeakers,spRef,recount,dirty,setMsg,kind,roster,onDrop:s=>{const d=[...new Set([...((work.meta&&work.meta.dropped)||[]),s.name,...(s.full?[s.full]:[])])];onSave({meta:{...(work.meta||{}),dropped:d}}).catch(()=>{});}});

  /* ---------- דגימת קול לכל דובר + תיקון דובר לאחור ---------- */
  const vs=useVoiceSample({au,src,setMsg});
  const sampLines=()=>spParas().map(p=>({speaker:spOf(p).textContent.replace(/:\s*$/,''),man:!!p.dataset.spman,chk:!!p.dataset.spchk,t:p.dataset.t!=null&&p.dataset.t!==''?+p.dataset.t:null,text:bodyText(p).trim()}));
  const endT=()=>{const x=a();return (x&&isFinite(x.duration)&&x.duration)||dur||null;};
  // בוחר דגימה לדוברים שאין להם דגימה שהוצמדה ידנית. לא מסמן שינוי (dirty): הדגימה נשמרת עם השמירה הבאה
  function refreshSamples(){
    if(!ed.current)return;
    const cur=spRef.current;if(!cur.length)return;
    const ex={};cur.forEach(x=>{if(x.sample)ex[x.name]=x.sample;});
    const next=pickSamples(sampLines(),endT(),ex);
    let ch=false;
    const list=cur.map(x=>{const n=next[x.name];const o=x.sample;
      if(!n&&!o)return x;
      if(n&&o&&n.t===o.t&&n.e===o.e&&!!n.pin===!!o.pin)return x;
      if(!n&&o&&o.pin)return x;
      ch=true;const y={...x};if(n)y.sample=n;else delete y.sample;return y;});
    if(ch){spRef.current=list;setSpeakers(list);}
  }
  useEffect(()=>{const t=setTimeout(refreshSamples,900);return()=>clearTimeout(t);
    // eslint-disable-next-line
  },[work.id,dur,speakers.length]);
  const spIdxOfCaret=()=>{const sel=getSelection();if(!sel.rangeCount||!ed.current.contains(sel.anchorNode))return -1;const p=paraOf(sel.getRangeAt(0).startContainer,ed.current);return p?spParas().indexOf(p):-1;};
  function sampleAction(i,v){
    const s=spRef.current[i];if(!s)return;
    let n=null,msg='';
    if(v==='samp:auto'){const list=spRef.current.map((x,k)=>{if(k!==i)return x;const y={...x};delete y.sample;return y;});spRef.current=list;setSpeakers(list);refreshSamples();dirty();setMsg(`הדגימה של "${s.name}" נבחרה מחדש אוטומטית.`);return;}
    if(v==='samp:caret'){
      const ix=spIdxOfCaret(),ls=sampLines();
      if(ix<0||ls[ix].speaker!==s.name){setMsg(`הסמן צריך לעמוד בפסקה של "${s.name}". כך הדגימה באה רק מקטע שהדובר שלו ידוע.`);return;}
      n=pinFromLine(ls,ix,endT());if(!n){setMsg('לפסקה הזו אין זמן או שהיא קצרה מדי לדגימה.');return;}
      msg=`הפסקה הזו היא עכשיו הדגימה של "${s.name}".`;
    }else if(v==='samp:now'){
      const x=a();n=x&&src?pinFromTime(x.currentTime,endT()):null;
      if(!n){setMsg('אין הקלטה פתוחה.');return;}
      msg=`מיקום ההשמעה הנוכחי (${fmtTime(n.t,true)}) הוא עכשיו הדגימה של "${s.name}". ודאי שהדובר באמת מדבר שם.`;
    }else return;
    const list=spRef.current.map((x,k)=>k===i?{...x,sample:n}:x);spRef.current=list;setSpeakers(list);dirty();setMsg(msg);
  }
  // פסקאות היעד של אימות: הפסקאות המסומנות, ואם אין סימון, הפסקה של הסמן
  function verTargets(){
    const r=selRange.current&&ed.current.contains(selRange.current.commonAncestorContainer)?selRange.current:lastCaret.current;
    if(!r||!ed.current.contains(r.commonAncestorContainer))return [];
    return [...ed.current.querySelectorAll('p')].filter(p=>!/\b(h1|h2|h3|tagline)\b/.test(p.className)&&(r.collapsed?p===paraOf(r.startContainer,ed.current):r.intersectsNode(p)));
  }
  function verifyFor(i){
    const sp=spRef.current[i];const ps=verTargets();
    if(!sp||!ps.length){setMsg('קודם מסמנים בתמליל את הפסקאות (או מעמידים את הסמן בפסקה), ואז בוחרים "אימות".');return;}
    snapSp(`אימות ${ps.length} פסקאות ל${sp.name}`);
    ps.forEach(p=>setSpeakerOn(p,sp,true,true));
    recount();dirty();setMsg(`${ps.length} פסקאות סומנו כ"${sp.name}" מאומת ✔. המערכת לא תשנה אותן, והן ישמשו עוגן לשאר הפסקאות. אפשר לבטל בכרטיס הדוברים.`);
  }
  function unverify(ps,what){
    ps=ps.filter(isVerified);if(!ps.length){setMsg('אין כאן פסקאות מאומתות.');return;}
    snapSp('הסרת אימות');
    ps.forEach(p=>{setVerified(p,false);p.removeAttribute('data-spman');});
    recount();dirty();setMsg(`האימות הוסר מ-${ps.length} פסקאות ${what}. הדובר נשאר, אבל הזיהוי הבא יכול לשנות אותו.`);
  }
  const spAction2=(i,v)=>{
    if(v&&v.startsWith('samp:'))sampleAction(i,v);
    else if(v==='ver')verifyFor(i);
    else if(v==='unver:sel')unverify(verTargets(),'מסומנות');
    else if(v==='unver:sp'){const n=spRef.current[i]&&spRef.current[i].name;unverify([...ed.current.querySelectorAll('p[data-spver]')].filter(p=>spOf(p)&&spOf(p).textContent.replace(/:\s*$/,'')===n),'של '+n);}
    else if(v==='unver:all')unverify([...ed.current.querySelectorAll('p[data-spver]')],'בתמליל');
    else spAction(i,v);
  };
  // לפני כל השמעה בודקים שהקטע עדיין של הדובר (אחרי החלפה, איחוד או זיהוי מחדש הפסקאות עוברות לאחרים). אם לא, בוחרים מחדש
  const playSample=i=>{
    const s=spRef.current[i];if(!s)return;
    if(!sampleStillValid(sampLines(),s.name,s.sample)){
      const wasPin=!!(s.sample&&s.sample.pin);
      const list=spRef.current.map((x,k)=>{if(k!==i)return x;const y={...x};delete y.sample;return y;});spRef.current=list;setSpeakers(list);
      refreshSamples();
      if(wasPin)setMsg(`הדגימה שקבעת ל"${s.name}" כבר לא שלו (הפסקה עברה לדובר אחר), אז נבחרה אחרת.`);
    }
    const t=spRef.current[i];
    if(!t||!okSample(t.sample)){setMsg(`אין עדיין קטע בטוח של "${s.name}" להשמעה. ב-⋯ של הדובר אפשר לקבוע אחד.`);return;}
    vs.play(t.name,t.sample);
  };
  useEffect(()=>{
    const h=e=>{
      if(!e.ctrlKey||!e.shiftKey||e.altKey||e.metaKey)return;
      const m=/^Digit([0-9])$/.exec(e.code);if(!m)return;
      e.preventDefault();e.stopPropagation();
      // 0: הדובר הבא ברשימה (עובר על כולם, גם מעל תשעה). שוב ושוב עד שמגיעים למי שמחפשים
      if(m[1]==='0'){
        const list=spRef.current;if(!list.length)return;
        const at=vs.playing?list.findIndex(x=>x.name===vs.playing):lastSamp.current;
        const n=list.length;let k=(at+1)%n,g=0;
        while(g<n&&!list[k].sample){k=(k+1)%n;g++;}
        lastSamp.current=k;vs.stop();setMsg('דגימה: '+list[k].name);playSample(k);return;
      }
      playSample(+m[1]-1);
    };
    window.addEventListener('keydown',h,true);
    return()=>window.removeEventListener('keydown',h,true);
  });
  const lastSamp=useRef(-1);
  // F10: תיקון דובר לאחור
  const [fix,setFix]=useState(null);
  function openFix(){
    if(!ed.current)return;
    const ps=spParas();if(!ps.length)return;
    const sel=getSelection();const range=sel.rangeCount&&ed.current.contains(sel.anchorNode)?sel.getRangeAt(0).cloneRange():null;
    let ix=range?ps.indexOf(paraOf(range.startContainer,ed.current)):-1;
    if(ix<0){const all=[...ed.current.querySelectorAll('p')];const cp=range?paraOf(range.startContainer,ed.current):null;ix=cp?ps.filter(q=>all.indexOf(q)<all.indexOf(cp)).length-1:ps.length-1;}
    if(ix<0)ix=0;
    const from=Math.max(0,ix-19);
    const win=ps.slice(from,ix+1);
    setFix({ps:win,range,lines:win.map((p,k)=>({i:k,speaker:spOf(p).textContent.replace(/:\s*$/,''),text:bodyText(p).trim().slice(0,90)}))});
  }
  function closeFix(){const f=fix;setFix(null);if(f&&f.range)setTimeout(()=>{ed.current.focus({preventScroll:true});const s=getSelection();s.removeAllRanges();s.addRange(f.range);},0);}
  function applyFix(idxs,name,ver){
    const sp=ensureSpeaker(name);
    snapSp(`${idxs.length} פסקאות ל${name}`);
    idxs.forEach(k=>{const p=fix.ps[k];if(p&&p.isConnected)setSpeakerOn(p,sp,true,!!ver);});
    recount();dirty();setMsg(`${idxs.length} פסקאות עברו ל"${name}"${ver?' (מאומת ✔)':''}. אפשר לבטל בכרטיס הדוברים.`);
    closeFix();setTimeout(refreshSamples,300);
  }
  // כל מי שהוקלד כמשתתף (דוברי הלקוח, נוכחים, משתתפים...) מופיע ברשימת הדוברים, גם אם המערכת לא זיהתה שדיבר
  useEffect(()=>{
    const add=missingAttendees(settings,work,spRef.current);if(!add.length)return;
    const cur=spRef.current;const used=new Set(cur.map(x=>x.code));
    const next=[...cur,...add.map((p,k)=>{const code=codeFor(p,used);used.add(code);return {...p,code,color:colorOf(cur.length+k)};})];
    spRef.current=next;setSpeakers(next);dirty();
  // eslint-disable-next-line
  },[settings.folders,work.meta&&work.meta.client,work.meta&&work.meta.vars,kind]);
  const {rulesPlan, setRulesPlan, rulesUndo, canUndoRules, setCanUndoRules, openRules, verbPlan, setVerbPlan, openVerbs, applyVerbs, applyRules, spellPlan, setSpellPlan, spellBusy, openSpell, punctPlan, setPunctPlan, openPunct, applyPunct, applySpell, undoRules}=useApplyPlans({ed,flush,rules,settings,work,kind,spRef,recount,dirty,setMsg});
  /* ---------- זיהוי דוברים מחדש (Claude) ---------- */
  const [smartOpen,setSmartOpen]=useState(false);
  const [detailsOpen,setDetailsOpen]=useState(false);
  const spParas=()=>[...ed.current.querySelectorAll('p')].filter(p=>spOf(p));
  const smartLines=()=>spParas().map(p=>({speaker:spOf(p).textContent.replace(/:\s*$/,''),man:!!p.dataset.spman,ver:isVerified(p),content:bodyText(p).trim(),t:p.dataset.t!=null&&p.dataset.t!==''?+p.dataset.t:null}));
  function applySmart(assign,people){
    snapSp('זיהוי דוברים חכם');
    const ps=spParas();
    const list=spRef.current.map(x=>({...x}));const used=new Set(list.map(x=>x.code));
    const spFor=pp=>{
      let o=list.find(x=>x.name===pp.tname);
      if(!o){o={name:pp.tname,gender:pp.gender||'',...(pp.fullText?{full:pp.fullText}:{}),color:colorOf(list.length)};o.code=codeFor(o,used);used.add(o.code);list.push(o);}
      else if(!o.gender&&pp.gender)o.gender=pp.gender;
      return o;
    };
    let n=0,chk=0;
    assign.forEach((a,k)=>{
      const p=ps[k];if(!p)return;
      if(isVerified(p))return;   // דובר מאומת גובר על כל החלטה של המערכת
      p.removeAttribute('data-spchk');p.removeAttribute('title');
      if(a.p>=0){const o=spFor(people[a.p]);if(o.name!==a.from)n++;setSpeakerOn(p,o,!!a.mine);}
      if(!a.mine)p.removeAttribute('data-spman');
      if((a.p>=0&&!a.sure)||a.mixed){p.dataset.spchk=((a.mixed?'נראה שמדברים כאן שניים. ':'')+(a.why||'לא בטוח')).trim();p.title='לבדיקה: '+p.dataset.spchk;chk++;}
    });
    // דוברים כלליים מהתוכנה (Speaker 1) שכבר לא נשארה להם אף פסקה יוצאים מהרשימה
    const inUse=new Set(ps.map(p=>spOf(p)&&spOf(p).textContent.replace(/:\s*$/,'')));
    const keep=list.filter(x=>inUse.has(x.name)||!/^(?:speaker|דובר|דוברת)\s*\d*$/i.test(x.name));
    spRef.current=keep;setSpeakers(keep);recount();dirty();
    setMsg(`זיהוי הדוברים הוחל: ${n} פסקאות קיבלו דובר אחר, ${assign.filter(a=>a.p<0).length} נשארו בלי זיהוי כי אין ראיה בטקסט${chk?`, ${chk} מסומנות בפס צהוב לבדיקה`:''}. אפשר לבטל בכרטיס הדוברים.`);
  }
  /* כפתור אחד: מריץ את הזיהוי מחדש על כל התמליל, כשהתיקונים הידניים (דובר שנבחר ידנית בפסקה) קבועים ומשמשים עוגן */
  const [quickBusy,setQuickBusy]=useState('');
  async function quickRedo(){
    flush();
    const fo=folderOf(settings,work);const meeting=kind==='meeting';
    const named=defaultPeople(work,fo,spRef.current,meeting).filter(p=>p.name.trim());
    if(named.length<2){setMsg('צריך לפחות שני דוברים עם שם. אפשר לפתוח "זיהוי דוברים מחדש" ולמלא משתתפים.');return;}
    const useRole=!!(fo&&fo.roleLabels);
    const lines=smartLines();
    const {pins,unmatched}=manualPins(lines,named,useRole,meeting);
    if(!Object.keys(pins).length){setMsg('עוד לא תיקנת דובר ידנית בפסקה, אז אין על מה להישען. מתקנים דובר (אות ו-Tab, F9 או בחירה בעכבר) ואז לוחצים שוב.');return;}
    setQuickBusy('מזהה מחדש...');
    try{
      const ctx={type:(work.meta&&work.meta.ctx&&work.meta.ctx.type)||(fo&&fo.ctxType)||'',notes:(work.meta&&work.meta.ctx&&work.meta.ctx.notes)||''};
      const habits=fo&&fo.habits?habitsForPrompt(fo.habits,named.map(p=>p.name.trim())):[];
      const r=await runSmartLines({pins,lines,client:named.map(p=>({...p,label:tnameOf(p,useRole,meeting)!==p.name?tnameOf(p,useRole,meeting):''})),ctx,sheet:null,habits,folder:fo?fo.name:'',
        onStep:(d,t)=>setQuickBusy(t>1?`מזהה... חלק ${Math.min(d+1,t)} מתוך ${t}`:'מזהה...')});
      applySmart(r.assign,peopleForApply(r,named,useRole,meeting));
      if(unmatched.length)setMsg(m=>m+' שים לב: תיקונים ל-'+unmatched.join(', ')+' לא נחשבו, כי השם לא ברשימת המשתתפים.');
    }catch(x){setMsg('הזיהוי מחדש נכשל: '+x.message+(/ANTHROPIC|key|מפתח/i.test(x.message)?'':' (אם זה חוזר, בודקים שהמפתח של Claude מוגדר בשרת)'));}
    setQuickBusy('');
  }
  function clearSpChecks(){ed.current.querySelectorAll('p[data-spchk]').forEach(p=>{p.removeAttribute('data-spchk');p.removeAttribute('title');});dirty();}
  function saveSmartPeople(named,ctx,useRole){
    onSave({meta:{...(work.meta||{}),client:named,ctx:ctx.type||ctx.notes?ctx:undefined}}).catch(()=>{});
    const f=folderOf(settings,work);
    if(f&&setSettings)setSettings({folders:(settings.folders||[]).map(x=>x.id===f.id?{...x,roleLabels:useRole||undefined,...(ctx.type?{ctxType:ctx.type}:{})}:x)});
  }
  function setKind(v){onSave({meta:{...(work.meta||{}),kind:v}}).catch(()=>{});}
  // בדיקת זכר/נקבה: מסמנת בתמליל "אני יודע" אצל דוברת וכו'. names: רק הדוברים האלה (ברירת מחדל: כולם)
  function checkGender(list,names,quiet){
    const gOf=Object.fromEntries(list.filter(x=>x.gender).map(x=>[x.name,x.gender]));
    // קודם מורידים סימונים ישנים של הדוברים שנבדקים
    let n=0;
    ed.current.querySelectorAll('p').forEach(p=>{
      const b=spOf(p);if(!b)return;const name=b.textContent.replace(/:\s*$/,'');
      if(names&&!names.includes(name))return;
      p.querySelectorAll('mark.gen').forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));p.normalize();
      const g=gOf[name];if(!g)return;
      const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);const nodes=[];let t;
      while((t=w.nextNode()))if(!t.parentNode.closest('b.sp,mark,span.tm'))nodes.push(t);
      nodes.forEach(node=>{
        const hits=genderHits(node.data,g);
        for(let k=hits.length-1;k>=0;k--){const h=hits[k];
          const r=document.createRange();r.setStart(node,h.start);r.setEnd(node,h.end);
          const mk=document.createElement('mark');mk.className='gen';mk.dataset.g=g;mk.dataset.fix=h.fix;
          r.surroundContents(mk);n++;}
      });
    });
    if(n)dirty();
    updateNav(-1);
    if(!quiet)setMsg(n?`נמצאו ${n} מקומות שבהם הלשון לא מתאימה למין של הדובר. הם בכרטיס "לבדיקה".`:'לא נמצאו מקומות שבהם הלשון לא מתאימה למין של הדובר.');
    return n;
  }
  function setGender(i,g){
    const list=speakers.map((s,j)=>j===i?{...s,gender:g}:s);
    setSpeakers(list);dirty();
    checkGender(list,[speakers[i].name],false);
  }
  /* ---------- F9: שם לדובר של הפסקה הנוכחית, תוך כדי עבודה ---------- */
  const [nameAsk,setNameAsk]=useState(null);   // {p, cur, range}
  function askName(){
    const sel=getSelection();if(!sel.rangeCount||!ed.current)return;
    const range=sel.getRangeAt(0).cloneRange();
    const p=paraOf(range.startContainer,ed.current);if(!p)return;
    const b=spOf(p);
    setNameAsk({p,range,cur:b?b.textContent.replace(/:\s*$/,''):''});
  }
  // "+ דובר": שואלים מיד את השם, במקום "דובר 3"
  function askNew(){
    const sel=getSelection();const range=sel.rangeCount&&ed.current&&ed.current.contains(sel.anchorNode)?sel.getRangeAt(0).cloneRange():null;
    setNameAsk({add:true,range});
  }
  function closeName(){
    const a=nameAsk;setNameAsk(null);
    if(a&&a.range)setTimeout(()=>{ed.current.focus({preventScroll:true});const s=getSelection();s.removeAllRanges();s.addRange(a.range);},0);
  }
  function nameAll(n,g){
    const i=speakers.findIndex(s=>s.name===nameAsk.cur);
    if(i>=0){renameSpeaker(i,n);if(g&&!speakers[i].gender)setTimeout(()=>setSpeakers(sp=>sp.map(x=>x.name===n&&!x.gender?{...x,gender:g}:x)),0);}
    closeName();
  }
  // דובר חדש לרשימה (או הקיים בשם הזה). מחזיר אותו
  function ensureSpeaker(n,g){
    let sp=speakers.find(s=>s.name===n);
    if(!sp){const used=new Set(speakers.map(x=>x.code));sp={name:n,gender:g||'',color:colorOf(speakers.length)};sp.code=codeFor(sp,used);
      const list=[...speakers,sp];spRef.current=list;setSpeakers(list);dirty();}
    return sp;
  }
  function nameAdd(n,g){
    const had=speakers.some(s=>s.name===n);const sp=ensureSpeaker(n,g);
    setMsg(had?`"${n}" כבר ברשימה. האות שלו: ${sp.code}.`:`"${n}" נוסף לדוברים. מקלידים ${sp.code} ואז Tab בפסקה שלו.`);
    closeName();
  }
  function nameThis(n,g){
    const sp=ensureSpeaker(n,g);
    setSpeakerOn(nameAsk.p,sp,true);recount();dirty();
    setMsg(`הפסקה עברה ל"${n}".`);
    closeName();
  }
  function addSpeaker(){
    const i=speakers.length;
    setSpeakers(sp=>[...sp,{name:'דובר '+(i+1),gender:'',code:CODES.find(c=>!sp.some(x=>x.code===c))||'',color:colorOf(i)}]);dirty();
  }
  // לחיצה על קוד בלוח: הפסקה שבה נמצא הסמן עוברת לדובר הזה


  /* ---------- הערות תיאור חזותי (וידאו): פסקה בלי דובר במקום שבו ההשמעה נמצאת ---------- */
  const VS=visualOf(settings);
  function openVisual(){
    const x=a();const t=x&&src?+x.currentTime.toFixed(1):null;
    const resume=!!(x&&src&&!x.paused&&VS.pause);
    if(resume)x.pause();
    setVnote({t,resume});setVkey(k=>k+1);
  }
  function closeVisual(back){
    const v=vnote;setVnote(null);
    if(v&&v.resume&&a())a().play().catch(()=>{});
    if(back&&ed.current)ed.current.focus({preventScroll:true});
  }
  function submitVisual(text){
    const v=vnote;text=(text||'').trim();if(!v||!text||!ed.current)return;
    const root=ed.current,ps=[...root.querySelectorAll('p')];
    const txt=formatVisual(text,v.t,VS.format);
    const sel=getSelection();
    const cp=sel.rangeCount&&root.contains(sel.anchorNode)?paraOf(sel.getRangeAt(0).startContainer,root):null;
    const timed=ps.map(p=>p.dataset.t!=null&&p.dataset.t!==''?+p.dataset.t:null);
    let k=v.t!=null?insertAfterIndex(timed,v.t):-1;
    let np=null,before=null;
    if(v.t!=null&&k<0&&timed.some(t=>t!=null))before=ps[timed.findIndex(t=>t!=null)];   // לפני הדיבור הראשון
    else if(k<0&&cp&&!cp.textContent.trim())np=cp;                                        // הסמן בפסקה ריקה: משתמשים בה
    if(!np){
      np=document.createElement('p');
      if(before)before.before(np);
      else if(k>=0)ps[k].after(np);
      else if(cp)cp.after(np);
      else root.appendChild(np);
    }
    np.className='tagline';np.removeAttribute('data-spchk');np.textContent=txt;
    if(v.t!=null)np.dataset.t=String(v.t);
    recount();dirty();
    np.scrollIntoView({block:'nearest'});
    setMsg('נוספה הערה חזותית.');
    closeVisual(true);
  }

  /* ---------- תגיות ופסקאות בלי פיסוק בסוף ---------- */
  const tags=tagsOf(settings);
  const allTags=[...tags.block,...tags.inline];
  function tagClick(t){
    const sel=getSelection();
    if(!sel.rangeCount||!ed.current.contains(sel.getRangeAt(0).startContainer)){setMsg('קודם מקמי את הסמן בתמליל.');return;}
    insertTag(t,tags.block.includes(t));recount();dirty();
  }
  const [np,setNp]=useState(null);
  function nextUnpunct(){
    const ps=[...ed.current.querySelectorAll('p')].filter(p=>{const b=spOf(p);return !endsWithMark(p.textContent.slice(b?b.textContent.length:0));});
    setNp(ps.length);if(!ps.length)return;
    const sel=getSelection();
    const curP=sel.rangeCount?paraOf(sel.getRangeAt(0).startContainer,ed.current):null;
    let target=ps[0];
    if(curP){const all=[...ed.current.querySelectorAll('p')];const ci=all.indexOf(curP);target=ps.find(p=>all.indexOf(p)>ci)||ps[0];}
    ed.current.focus();
    const r=document.createRange();r.selectNodeContents(target);r.collapse(false);sel.removeAllRanges();sel.addRange(r);
    target.scrollIntoView({block:'center',behavior:'smooth'});
    if(src){const t=timeAt(target);if(t!=null)seekTo(Math.max(0,t));}
  }

  /* ---------- בדיקה לפני ייצוא ---------- */
  const [pre,setPre]=useState(null); // {issues,fromExport}
  function runPreCheck(fromExport,only){
    const ps=[...ed.current.querySelectorAll('p')];
    const issues=findIssues(ps.map(p=>{const b=spOf(p);return {body:bodyText(p),spName:b?b.textContent.replace(/:\s*$/,''):'',cls:p.className};}),settings.opts)
      .map(x=>({...x,line:ps[x.i].dataset.n||String(x.i+1)}));
    setPre({issues,fromExport,only});return only?issues.filter(x=>x.kind===only):issues;
  }
  function jumpIssue(x){
    const p=[...ed.current.querySelectorAll('p')][x.i];if(!p)return;
    const b=spOf(p);const off=(b?b.textContent.length:0)+x.at;
    ed.current.focus({preventScroll:true});caretAtOffset(p,off);
    const sel=getSelection();for(let k=0;k<(x.len||0);k++)sel.modify('extend','forward','character');
    p.scrollIntoView({block:'center',behavior:'smooth'});
    if(src){const t=timeAt(p);if(t!=null)seekTo(Math.max(0,t));}
  }
  function exportClick(){
    flush();
    if(!pre||!pre.fromExport){const is=runPreCheck(true);if(is.length)return;}
    setPre(null);goExport&&goExport();
  }

  /* ---------- סימונים ---------- */
  const marks=()=>ed.current?[...ed.current.querySelectorAll(MARK_SEL)]:[];
  const rulesById=useRef(new Map());
  useEffect(()=>{rulesById.current=new Map(rules.map(r=>[r.id,r]));},[rules]);
  function updateNav(i){
    const ms=marks();
    ed.current.querySelectorAll('mark.cur').forEach(m=>m.classList.remove('cur'));
    if(ms[i])ms[i].classList.add('cur');
    let info=null;const m=ms[i];
    if(m&&m.dataset.id){const r=rulesById.current.get(m.dataset.id);if(r){const c=m.dataset.ctx;info={auto:m.classList.contains('lrn-a'),r,ctx:c||'',cs:c&&r.contexts?r.contexts[c]:null,...(()=>{const t=markTexts(m.textContent,r.wrong,r.right,m.classList.contains('lrn-a'));return {rw:t.wrong,rr:t.right};})()};}}
    else if(m&&m.classList.contains('kw'))info={kw:true};
    else if(m&&m.classList.contains('gen'))info={gen:m.dataset.g,fix:m.dataset.fix};
    if(info&&m){
      const p=paraOf(m,ed.current);
      info.word=m.textContent;info.line=p?[...ed.current.querySelectorAll('p')].indexOf(p)+1:0;
      info.same=m.dataset.id?ms.filter(x=>x.dataset.id===m.dataset.id).length:0;
    }
    setNav({cur:i,count:ms.length,info});
  }
  // "תמיד תקין": מכבה את הכלל ומוריד את כל הסימונים שלו בתמליל
  async function ruleOff(r){
    if(!confirm(`לא לסמן יותר את "${r.wrong}" כחשוד? כל ${nav.info.same} הסימונים שלו בתמליל יורדו.`))return;
    ed.current.querySelectorAll(MARK_SEL).forEach(m=>{if(m.dataset.id===r.id)m.replaceWith(document.createTextNode(m.textContent));});
    ed.current.normalize();dirty();
    try{await updateRule(r.id,{mode:'off'});refreshRules();}catch(e){setMsg('לא הצלחתי לשמור בזיכרון: '+e.message);}
    const left=marks().length;updateNav(left?Math.min(nav.cur,left-1):-1);
  }
  // מילה רגישה (פס אדום): מורידה אותה מהרשימה בהגדרות ומוריד את כל הסימונים שלה בתמליל
  function kwOff(word){
    const w=word.trim();
    if(!confirm(`להפסיק לסמן את "${w}" כמילה רגישה? היא תוסר מרשימת המילים הרגישות בהגדרות, וכל הסימונים האדומים שלה בתמליל יורדו.`))return;
    const list=(settings.kw||'').split(/[,\n]/).map(x=>x.trim()).filter(x=>x&&x!==w);
    setSettings({kw:list.join(', ')});
    ed.current.querySelectorAll('mark.kw').forEach(m=>{if(m.textContent.trim()===w)m.replaceWith(document.createTextNode(m.textContent));});
    ed.current.normalize();dirty();
    const left=marks().length;updateNav(left?Math.min(nav.cur,left-1):-1);
  }
  function markNav(dir){
    const ms=marks();if(!ms.length){updateNav(-1);return;}
    const i=nav.cur<0?(dir>0?0:ms.length-1):(nav.cur+dir+ms.length)%ms.length;
    updateNav(i);const m=ms[i];m.scrollIntoView({block:'center',behavior:'smooth'});
    const p=paraOf(m,ed.current);
    if(p&&src){const t=timeAt(p,m,0);seekTo(Math.max(0,(t||0)-2));}
  }
  function resolveMark(text){
    const ms=marks();const m=ms[nav.cur];if(!m){markNav(1);return;}
    m.replaceWith(document.createTextNode(text!=null?text:m.textContent));ed.current.normalize();
    dirty();
    const left=marks().length;if(!left){updateNav(-1);return;}
    updateNav(Math.min(nav.cur,left-1));
  }

  function restoreDraft(){
    const d=draft;if(!d)return;
    ed.current.innerHTML=d.html;
    if(Array.isArray(d.speakers)&&d.speakers.length){spRef.current=d.speakers;setSpeakers(d.speakers);}
    recount();listMarks();setDraft(null);flush();
  }

  /* ---------- צורות מספרים: נלמדות מיד כשאת כותבת "סעיף 3" ומוחלות על כל התמליל ---------- */
  function learnStyle(word){
    const st=numStylesOf(settings);if(st.after.includes(word))return;
    const after=[...st.after,word];
    setSettings({numStyles:{...(settings.numStyles||{}),after,removed:(st.removed||[]).filter(x=>x!==word)}});
    const sel=getSelection();let cp=sel.rangeCount?sel.anchorNode:null;
    while(cp&&cp.nodeName!=='P')cp=cp.parentNode;
    const r=applyNumStyles(ed.current,{...st,after},cp);
    if(r.n)dirty();
    setStyleNote({word,n:r.n,undo:r.undo});
  }
  function undoStyle(){
    const s=styleNote;if(!s)return;
    if(undoNumStyles(s.undo))dirty();
    const st=numStylesOf(settings);
    setSettings({numStyles:{...(settings.numStyles||{}),after:st.after.filter(x=>x!==s.word),removed:[...(st.removed||[]).filter(x=>x!==s.word),s.word]}});
    setStyleNote(null);
  }

  /* ---------- סיום ולמידה ---------- */
  // fromExport: למידה אוטומטית אחרי ייצוא (העבודה גמורה), בלי לסמן אותה כסגורה
  async function finish(fromExport){
    if(busy)return;setBusy(true);if(!fromExport)setMsg('');
    try{
      const res=await learnEdits({rules,settings,baseline:work.baseline,learnedFrom:work.learned_from,
        paras:readParas(ed.current),name:work.name,raw:work.raw});
      clearTimeout(saveT.current);saveT.current=null;
      if(res.numStyles)setSettings(res.numStyles.patch);
      if(res.settingsPatch)setSettings(res.settingsPatch);
      const prev=(workR.current.meta||{}).lastLearn;
      const lastLearn=res.none&&prev?{...prev,msg:res.msg}:{at:new Date().toISOString(),msg:res.msg,items:(res.items||[]).slice(0,60)};
      await onSave({html:cleanHtml(ed.current.innerHTML),speakers,learned_from:res.learnedFrom,meta:{...(workR.current.meta||{}),lastLearn,...(fromExport?{}:{doneAt:new Date().toISOString()})},...(fromExport?{}:{status:'done'})});
      if(fromExport){if(!res.none)await refreshRules();setMsg(m=>m+' '+res.msg);setBusy(false);return;}
      setSaved('נשמר בענן '+new Date().toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'}));
      if(!res.none)await refreshRules();
      setMsg(res.msg);
    }catch(e){setMsg('הלמידה לא נשמרה: '+e.message);}
    setBusy(false);
  }

  const m0=work.meta||{};
  /* ---------- סעיפים (ישיבות): הוספת כותרת במקום הסמן או במקום שבו ההקלטה עומדת ---------- */
  function addSection(title,lvl,where){
    const root=ed.current;if(!root)return;
    let before=null,t=null;                       // before: הפסקה שהכותרת נכנסת לפניה (null = בסוף)
    const x=a();
    if(where==='play'&&x&&x.src){
      const {ps,ts}=times();t=x.currentTime;
      const i=ts.findIndex(v=>v>t+0.05);before=i<0?null:ps[i];
    }else{
      const r=lastCaret.current;
      const p=r&&root.contains(r.startContainer)?paraOf(r.startContainer,root):null;
      if(p&&!p.classList.contains('h1')&&!p.classList.contains('h2')&&!p.classList.contains('h3')){
        const rest=textAfter(p,r.startContainer,r.startOffset).trim();
        if(!rest)before=p.nextElementSibling;
        else if(!textBefore(p,r.startContainer,r.startOffset).trim())before=p;
        else{ // באמצע פסקה: מפצלים, והמשך הפסקה (עם אותו דובר) יורד אחרי הכותרת
          const b=spOf(p),sp=b&&spRef.current.find(o=>o.name===b.textContent.replace(/:\s*$/,''));
          const np=splitAt(p,r.startContainer,r.startOffset);if(sp)setSpeakerOn(np,sp);before=np;
        }
      }else if(p)before=p.nextElementSibling;
    }
    const tt=before?timeAt(before):(t!=null?t:(x&&x.src?x.currentTime:null));
    const h=document.createElement('p');h.className='h'+lvl;
    h.textContent=headingText(root,before,lvl,title);
    if(tt!=null)h.dataset.t=String(Math.round(tt*10)/10);
    root.insertBefore(h,before);
    const renum=resequence(root);
    recount();dirty();setMsg(renum?'הסעיף נוסף, והמספור של הסעיפים שאחריו עודכן.':'הסעיף נוסף לתמליל.');
    h.scrollIntoView({block:'center',behavior:'smooth'});
    h.classList.add('flash');setTimeout(()=>h.classList.remove('flash'),1600);
  }
  function goSection(el){
    if(!el||!ed.current.contains(el))return;
    el.scrollIntoView({block:'center',behavior:'smooth'});
    const c=document.createRange();c.selectNodeContents(el);c.collapse(false);const sel=getSelection();sel.removeAllRanges();sel.addRange(c);
    if(src){const t=timeAt(el);if(t!=null)seekTo(Math.max(0,t-1));}
  }
  /* ---------- מצב מסך מלא: רק התמליל והנגן. הבחירה נשמרת בהגדרות ---------- */
  const focusOn=!!P.focus;
  const setFocus=on=>{
    setSettings({player:{...(settings.player||{}),focus:on}});
    try{if(on&&!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});
      else if(!on&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});}catch(e){}
  };
  const setFocusR=useRef(setFocus);setFocusR.current=setFocus;
  useEffect(()=>{
    document.body.classList.toggle('ws-focus',focusOn);
    return ()=>document.body.classList.remove('ws-focus');
  },[focusOn]);
  useEffect(()=>{
    if(!focusOn)return;
    // Esc יוצא מהמצב (אם פתוח חלון או שורת חיפוש, ה-Esc שלהם נסגר קודם ולא מגיע לכאן)
    const onKey=e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('.findbar,.modal,.popup'))setFocusR.current(false);};
    // יציאה ממסך מלא של הדפדפן (Esc שלו) מחזירה גם את הפריסה הרגילה
    const onFs=()=>{if(!document.fullscreenElement)setFocusR.current(false);};
    window.addEventListener('keydown',onKey);document.addEventListener('fullscreenchange',onFs);
    return ()=>{window.removeEventListener('keydown',onKey);document.removeEventListener('fullscreenchange',onFs);};
  },[focusOn]);
  const isVid=isVideoFile(file);
  const Media=isVid?'video':'audio';
  const vsize=P.videoSize||'m';
  const vprops=isVid?{className:'pl-video vs-'+vsize+((noPic||P.hideVideo)?' off':''),playsInline:true,onClick:toggle,title:'לחיצה: הפעלה ועצירה'}:{};
  return (
    <div className={'ws'+(focusOn?' focus':'')}>
      <PlayerBar focus={focusOn} onFocus={()=>setFocus(!focusOn)} work={work} onRename={v=>onSave({name:v}).catch(()=>{})} file={file} pedal={pedal} onConnectPedal={()=>connectPedal().catch(e=>setErr(e.message))}
        saved={saved} src={src} handle={handle} reopen={reopen} openAudio={openAudio} onPickFile={loadFile}
        cur={cur} dur={dur} playing={playing} jump={jump} toggle={toggle} rate={P.rate||1}
        setRate={v=>setSettings({player:{...(settings.player||{}),rate:v}})} isVideo={isVid&&!noPic} videoSize={vsize} hideVideo={!!P.hideVideo}
        setVideo={patch=>setSettings({player:{...(settings.player||{}),...patch}})} seekTo={seekTo} err={err} onRange={setRange}>
        <Media ref={au} src={src||undefined} preload="auto" {...vprops} onTimeUpdate={onTime} onPlay={()=>setPlaying(true)} onPause={()=>{setPlaying(false);setTimeout(()=>savePos(true),50);}}
          onLoadedMetadata={e=>{if(e.target.videoWidth===0&&isVid)setNoPic(true);if(isFinite(e.target.duration)){setDur(e.target.duration);audioMeta(e.target.duration);}e.target.playbackRate=+P.rate||1;timesCache.current=null;
            if(!audioRestored.current){audioRestored.current=true;const lp=lastPosOf();if(lp&&lp.t&&lp.t<(e.target.duration||1e9))e.target.currentTime=lp.t;{const r=rangeNow();if(r&&(e.target.currentTime<r.start||(r.end!=null&&e.target.currentTime>r.end)))e.target.currentTime=r.start;}}}}
          onError={()=>src&&setErr('הדפדפן לא מצליח לנגן את הקובץ הזה. אם זה WMA, צריך להמיר אותו ל-MP3 או M4A.')}/>
      </PlayerBar>

      <div className="ws-body" style={{'--sidew':sideW+'px'}}>
        <div className="side-resize" style={{left:sideW-4}} onPointerDown={dragSide} title="גררי כדי להרחיב או לצמצם את הפאנל"/>
        <div className="ws-pagewrap">
          {find.bar}
          {draft&&<div className="draft-note" role="alert">
            נמצא במחשב הזה נוסח של העבודה שלא הגיע לענן (מ-{new Date(draft.at).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}).
            <button className="btn btn-run btn-sm" onClick={restoreDraft}>לשחזר אותו</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>{delDraft(draftKey);setDraft(null);}}>להשאיר את מה שבענן</button></div>}
          <div className={'ws-page'+(focusPct()?' has-line':'')} ref={pageRef}>
            <div ref={ed} id="editor" data-kind={kind} contentEditable suppressContentEditableWarning spellCheck={false}
              onKeyDown={onKeyDown} onKeyUp={e=>{if(/^(Enter|Tab|Backspace|Arrow(Up|Down)|Page(Up|Down))$/.test(e.key)||(e.ctrlKey&&/^(Home|End)$/.test(e.key)))followCaret();}}
              onInput={onInput} onPaste={onPaste} onMouseDown={onMouseDown} onClick={onClick}/>
          </div>
          {(focusPct()>0||lineDrag!=null)&&<div className={'focusline'+(lineDrag!=null?' drag':'')} style={{top:(lineDrag??focusPct())+'%'}}>
            <span className="fl-handle" onPointerDown={dragLine} title="קו הכתיבה: גררי למעלה או למטה">▸</span></div>}
          {styleNote&&<div className="style-note" role="status">
            למדתי: מספר אחרי "{styleNote.word}" נכתב בספרות{styleNote.n?`, ועדכנתי ${styleNote.n} פסקאות בתמליל`:''}.
            <button className="lnk" onClick={undoStyle}>ביטול</button>
            <button className="lnk" onClick={()=>setStyleNote(null)} title="סגירה">✕</button></div>}
        </div>

        <aside className="ws-side">
          {kind==='meeting'&&<SectionsPanel heads={heads} active={activeHead} hasAudio={!!src} act={{add:addSection,go:goSection}}/>}
          <SpeakersCard speakers={speakers} kind={kind} setKind={setKind} counts={counts} verCounts={verCounts} roster={roster} canUndoSp={canUndoSp}
            act={{swapSpeaker,setCode,renameSpeaker,setGender,spAction:spAction2,openFix,samples:{play:playSample,playing:vs.playing},setFull,undoSp,checkGender,openSmart:()=>{flush();setSmartOpen(true);},openDetails:()=>setDetailsOpen(true),quickRedo,quickBusy,clearSpChecks,askName,addSpeaker:askNew}}/>
          <TimeMarksCard tms={tms} goMark={goMark} delMark={delMark}/>
          <ReviewCard nav={nav} np={np} markNav={markNav} nextUnpunct={nextUnpunct} resolveMark={resolveMark} ruleOff={ruleOff} kwOff={kwOff} rulesAct={{open:openRules,verbs:()=>openVerbs(false),undo:undoRules,canUndo:canUndoRules,spell:openSpell,spellBusy,teach:teach.start,punct:openPunct}}/>
          <TagsCard allTags={allTags} blockCount={tags.block.length} tagClick={tagClick} onNote={note.start}/>
          <VisualCard key={vkey} open={!!vnote} t={vnote&&vnote.t} fmt={VS.format} isVideo={isVid} onOpen={openVisual} onSubmit={submitVisual} onCancel={()=>closeVisual(true)}/>
          {pre&&<PreCheckCard issues={pre.issues} only={pre.only} fromExport={pre.fromExport} onJump={jumpIssue} onRecheck={()=>runPreCheck(pre.fromExport,pre.only)}
            onExport={()=>{flush();setPre(null);goExport&&goExport();}} onClose={()=>setPre(null)}/>}
          <FinishCard busy={busy} msg={msg} lastLearn={m0.lastLearn} onExport={exportClick} onPreCheck={()=>runPreCheck(false)} onPunctSuggest={()=>runPreCheck(false,'academy')}
            onFinish={()=>finish(false)} onReview={()=>{flush();goReview();}}/>
        </aside>
      </div>
        {acPop.el}{teach.el}{note.el}
        {fix&&<FixSpeakerRun lines={fix.lines} speakers={speakers} onApply={applyFix} onClose={closeFix}/>}
        {nameAsk&&<NameSpeaker cur={nameAsk.cur} add={nameAsk.add} speakers={speakers} roster={roster} onAll={nameAll} onThis={nameThis} onAdd={nameAdd} onClose={closeName}/>}
        {verbPlan&&<ApplyRules plan={verbPlan} onApply={applyVerbs} onClose={()=>setVerbPlan(null)} title="התאמת גוף בפעלים"
          hint="הפועל לא מתאים לכינוי שלפניו (למשל: אני יהיה ← אני אהיה, אנחנו יהיה ← אנחנו נהיה). אלה הצעות בלבד (גוף ראשון עתיד נבדק לכל פועל, מול המילון): אפשר להוריד את הסימון ממה שלא נכון. הפעלים שהמערכת מכירה: להיות, לבוא, ללכת, לעשות, לקבל, לדעת, לרצות ועוד." emptyText="לא נמצאו פעלים שלא מתאימים לכינוי ✓"/>}
        {rulesPlan&&<ApplyRules plan={rulesPlan} onApply={applyRules} onClose={()=>setRulesPlan(null)}/>}
        {punctPlan&&<ApplyRules plan={punctPlan} title="פיסוק לפי התיקונים שלי" emptyText="אין כאן הצעות מהלמידה: המערכת עוד לא למדה מספיק מהתיקונים שלך, או שהכול כבר מתאים. כללי האקדמיה (פסיק לפני ו' החיבור, נקודתיים לפני ציטוט) נמצאים בכפתור 'פיסוק לפי האקדמיה' בכרטיס הסיום." hint={`${punctPlan.changes.length} מקומות שבהם, לפי מה שתיקנת בעבודות קודמות, חסר או מיותר פסיק או נקודה. אפשר להוריד את הסימון ממה שלא רוצים.`} emptyText="אין הצעות פיסוק: או שעוד לא נלמד מספיק, או שהכול כבר מתאים ✓" onApply={applyPunct} onClose={()=>setPunctPlan(null)}/>}
        {spellPlan&&<ApplyRules plan={spellPlan} title="שגיאות כתיב ברורות (Claude)" onApply={applySpell} onClose={()=>setSpellPlan(null)}/>}
        {detailsOpen&&<MeetingDetails work={work} settings={settings} folder={folderOf(settings,work)} onSave={onSave} onClose={()=>setDetailsOpen(false)}/>}
        {smartOpen&&<SmartRedo work={work} settings={settings} folder={folderOf(settings,work)} speakers={speakers} kind={kind}
          getLines={smartLines} onApply={applySmart} onSavePeople={saveSmartPeople} onClose={()=>setSmartOpen(false)}/>}
    </div>
  );
}
