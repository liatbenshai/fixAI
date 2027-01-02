'use client';
import { hiSupported, setHilite, setAnchorMarks, wordRangeAt } from '../lib/wordHilite';
import {useEffect,useRef,useState,useCallback,useMemo} from 'react';
import {createPortal} from 'react-dom';
import FidelityReview from './work/FidelityReview.js';
import {readParas,learnEdits,previewLearning,fmtTime,withCodes,headingOf,isNoteText} from '../lib/doc.js';
import {markTexts} from '../lib/prefix.js';
import {parseLines,tsSeconds,setRepeatKeep,repeatKeepList} from '../lib/engine.js';
import {CODES,colorOf,codeFor} from '../lib/speakers.js';
import {rangeOf,rangesOf,snapToRanges,metaWithRanges} from '../lib/range.js';
import {canPick,pickAudio,reopenHandle,loadHandle,updateRecordingHandle} from '../lib/audio.js';
import {recordingMeta,recordingEditBlocked} from '../lib/recordingAttachment.js';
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
import {weight,snapToWordStart} from '../lib/wordTime.js';
import {mergeAnchors,parseManual,addManual,fracFromTime,timeFromFrac} from '../lib/anchors.js';
import {renumber,cleanHtml,paraOf,spOf,textBefore,textAfter,bodyText,tidyLead,caretToStart,tidyInner,caretAtOffset,setSpeakerOn,setVerified,isVerified,isUnsure,speakerHeads} from './work/dom.js';
import {handleTab,handleEnter,handleBackspace} from './work/editorKeys.js';
import PreCheckCard from './work/PreCheck.js';
import {useLastPosition} from './work/useLastPosition.js';
import {useWorkTimer} from './work/useWorkTimer.js';
import {useSpeakerOps} from './work/speakers/useSpeakerOps.js';
import {useSamples} from './work/speakers/useSamples.js';
import {useVerify} from './work/speakers/useVerify.js';
import {useFixBack} from './work/speakers/useFixBack.js';
import {useSmart} from './work/speakers/useSmart.js';
import {useUnsure} from './work/speakers/useUnsure.js';
import ParaMenu from './work/speakers/ParaMenu.js';
import {smartLines as smartLinesOf} from './work/speakers/lines.js';
import {useApplyPlans} from './work/useApplyPlans.js';
import MeetingDetails from './work/MeetingDetails.js';
import SmartRedo from './work/SmartRedo.js';
import ApplyRules from './work/ApplyRules.js';
import CrossFix from './work/CrossFix.js';
import {fixesFromEdits,mergeFixes} from '../lib/crossFix.js';
import NameSpeaker from './work/NameSpeaker.js';
import FixSpeakerRun from './work/FixSpeakerRun.js';
import SimilarFix from './work/SimilarFix.js';
import VoiceIdRun from './work/VoiceIdRun.js';
import {useVoiceId} from './work/speakers/useVoiceId.js';
import SectionsPanel from './work/SectionsPanel.js';
import {useFold,setFold} from '../lib/foldStore.js';
import RecorderPages from './work/RecorderPages.js';
import {listSections,sectionOf,headingText,resequence} from '../lib/sections.js';
import {findIssues} from '../lib/precheck.js';
import {loadDict,isWord,addOkWords} from '../lib/hebDict.js';
import {isVideoFile,visualOf,formatVisual,insertAfterIndex} from '../lib/visual.js';
import {matches} from '../lib/shortcuts.js';
import useAudioTools from './work/useAudioTools.js';
import {effectiveRate,clampSlow,clampEq,clampLvl,packAud,unpackAud,sameAud} from '../lib/audioPrefs.js';
import {gainOf,withGain} from '../lib/speakerGain.js';
import {soloFactor,soloAction,nextTurn,prevTurn} from '../lib/soloSpeaker.js';
import useTracks from './work/useTracks.js';
import useParts from './work/useParts.js';
import TracksBar from './work/TracksBar.js';
import useFinalCheck from './work/FinalCheck.js';
import {onPedal,onPedalStatus,autoConnectPedal,connectPedal,DEFAULT_PLAYER} from '../lib/pedal.js';

const WORD_LEAD=0.6; // שניות אחורה מהמילה המוערכת, כדי לא לפספס את תחילתה
const MARK_SEL='mark.lrn-a,mark.lrn-f,mark.kw,mark.gen';
export default function WorkScreen({work,rules,historyModel,settings,setSettings,refreshRules,audioFile,onAudioFileChange,onSave,goReview,goExport}){
  const ed=useRef(null),au=useRef(null);
  const P={...DEFAULT_PLAYER,...(settings.player||{})};
  const Pref=useRef(P);Pref.current=P;
  const SetRef=useRef(settings);SetRef.current=settings;
  const [speakers,setSpeakers]=useState(()=>withCodes(work.speakers||[]));
  const spRef=useRef(speakers);spRef.current=speakers;
  const [counts,setCounts]=useState({});const [verCounts,setVerCounts]=useState({});const [unsureCounts,setUnsureCounts]=useState({});
  const [src,setSrc]=useState(null);
  const [solo,setSolo]=useState(null);       // {name,mode}: שומעים רק דובר אחד (דילוג על האחרים או הנמכתם)
  const soloR=useRef(null);soloR.current=solo;
  const spkCache=useRef(null);
  const [nowSpk,setNowSpk]=useState('');   // הדובר שמדבר עכשיו בהקלטה (לעוצמה לפי דובר)
  const [file,setFile]=useState(null);
  const recordingFile=useRef(null),audioEpoch=useRef(0),audioChanging=useRef(false);
  const [changingAudio,setChangingAudio]=useState(false);
  const pendingDuration=useRef(null);
  const [audioRevision,setAudioRevision]=useState(0);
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
  const refreshAnchorMarksR=useRef(null);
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
    ed.current&&ed.current.querySelectorAll('p').forEach(p=>{const on=!p.querySelector('b.sp')&&!/\b(h1|h2|h3|tagline)\b/.test(p.className)&&isNoteText(p.textContent);if(p.classList.contains('note')!==on)p.classList.toggle('note',on);});
    // פסקאות המשך נספרות לדובר שלפניהן, וגם אימות וסימון "לא בטוח" של הפסקה הראשונה חלים עליהן
    const c={},vc={},uc={};
    speakerHeads(ed.current).forEach((h,p)=>{const n=spOf(h).textContent.replace(/:\s*$/,'');c[n]=(c[n]||0)+1;if(h.dataset.spver)vc[n]=(vc[n]||0)+1;if(h.dataset.spun)uc[n]=(uc[n]||0)+1;});
    // פסקת המשך מציגה בעמודת הדובר את שם הדובר שלפניה (בצבע שלו), ולא רק "המשך"
    ed.current&&ed.current.querySelectorAll('p').forEach(q=>{if(!spOf(q)&&q.dataset.cont){delete q.dataset.cont;q.style.removeProperty('--cc');}});
    speakerHeads(ed.current).forEach((h,q)=>{if(h===q)return;const b=spOf(h),n=b.textContent.replace(/:\s*$/,'');if(q.dataset.cont!==n)q.dataset.cont=n;if(q.style.getPropertyValue('--cc')!==b.style.color)q.style.setProperty('--cc',b.style.color||'#9aa8b6');});
    setCounts(c);
    setVerCounts(vc);
    setUnsureCounts(uc);refreshHeads();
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
    ed.current.innerHTML=work.html||'';edEl.current=ed.current;setTimeout(()=>refreshAnchorMarksR.current&&refreshAnchorMarksR.current(),0);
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
    addOkWords(settings.okWords);setRepeatKeep(settings);
    loadDict().then(()=>{
      if(!ed.current)return;
      const bad=[...ed.current.querySelectorAll('mark.lrn-f')].filter(m=>!m.dataset.ctx&&!/\s/.test(m.textContent.trim())&&isWord(m.textContent)===true);
      if(!bad.length)return;
      bad.forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));
      ed.current.normalize();recount();listMarks();setTimeout(()=>flush(),0);
    });
    autoConnectPedal();
    const epoch=audioEpoch.current;
    // גם כשקובץ הועבר מהטופס, טוענים את הידית כדי שאפשר יהיה לנתק אותה.
    if(audioFile)loadFile(audioFile);
    loadHandle(work.id).then(async h=>{
      if(!h||epoch!==audioEpoch.current)return;setHandle(h);
      if(audioFile)return;
      try{if(await h.queryPermission({mode:'read'})==='granted'){
        const f=await h.getFile();if(epoch===audioEpoch.current)loadFile(f);
      }}catch(e){}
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
    return ()=>{audioEpoch.current++;off();mo.disconnect();cancelAnimationFrame(rnf);window.removeEventListener('beforeunload',onLeave);window.removeEventListener('pagehide',flushOnHide);window.removeEventListener('timlul-save',saveNow);document.removeEventListener('visibilitychange',onVis);window.removeEventListener('blur',flushOnHide);savePos(true,true);if(saveT.current)flush();};
    // eslint-disable-next-line
  },[work.id]);
  useEffect(()=>()=>{if(src)URL.revokeObjectURL(src);},[src]);

  // שם ואורך ההקלטה בלבד נשמרים בעבודה, לייצוא.
  function audioMeta(d){
    if(!file||recordingFile.current!==file)return;
    if(audioChanging.current){pendingDuration.current={file,d};return;}
    persistRecordingDuration(file,d);
  }
  function persistRecordingDuration(f,d){
    if(!f||recordingFile.current!==f)return;
    const m=workR.current.meta||{};
    if(m.audioName===f.name&&m.audioSize===f.size&&m.fLen&&
       (recordingEditBlocked(m)||m.duration===d))return;
    if(recordingEditBlocked(m)&&m.fLen)return;
    return onSave({meta:recordingMeta(m,f,d)}).catch(e=>setErr('פרטי ההקלטה לא נשמרו: '+e.message));
  }
  const playTried=useRef(null);
  function loadFile(f){
    playTried.current=null;recordingFile.current=f;
    setFile(f);setNoPic(false);setSrc(URL.createObjectURL(f));setErr('');
  }
  // המרת פורמט ישן לא יכולה להחזיר הקלטה שכבר הוחלפה או נותקה.
  async function onPlayFail(){
    if(!src||!file||recordingFile.current!==file)return;
    const epoch=audioEpoch.current;
    if(playTried.current===file){setErr('הדפדפן לא מצליח לנגן את הקובץ הזה.');return;}
    playTried.current=file;
    setErr('');setMsg('הדפדפן לא מנגן את הפורמט הזה, מכינה עותק לנגינה (רק לנגינה, לא נשמר)...');
    try{
      const {playableUrl}=await import('../lib/ffmpegSlice.js');
      if(epoch!==audioEpoch.current)return;
      const u=await playableUrl(file,p=>{if(epoch===audioEpoch.current)setMsg('מכינה עותק לנגינה... '+Math.round(p*100)+'%');});
      if(epoch!==audioEpoch.current){URL.revokeObjectURL(u);return;}
      setSrc(u);setMsg('');
    }catch(e){if(epoch===audioEpoch.current){setMsg('');setErr('לא הצלחתי להכין עותק לנגינה ('+(e&&e.message||'שגיאה')+'). אם הקובץ גדול מאוד, אפשר לנסות פורמט אחר.');}}
  }
  function canEditRecording(detach=false){
    if((detach||recordingFile.current)&&recordingEditBlocked(workR.current.meta)){
      setErr('בעבודה עם חלקים או גיבויים יש לשמור על ציר הזמן. החלפה או ניתוק של ההקלטה הראשית אינם זמינים כרגע.');return false;
    }
    return !audioChanging.current;
  }
  async function changeRecording(f,h=null){
    if(!canEditRecording(!f))return;
    const preserveTimeline=recordingEditBlocked(workR.current.meta);
    audioChanging.current=true;pendingDuration.current=null;setChangingAudio(true);
    const epoch=++audioEpoch.current;
    try{
      // אם המשתמשת ביטלה את בחירת הקובץ לא מגיעים לכאן. שינוי הידית קודם לשינוי בנגן.
      await updateRecordingHandle(work.id,h);
      if(epoch!==audioEpoch.current)return;
      if(au.current)au.current.pause();
      audioRestored.current=false;timesCache.current=null;setPlaying(false);setCur(0);setDur(0);
      tools.clearLoop();setSolo(null);setNowSpk('');setVnote(null);setAudioRevision(v=>v+1);
      setHandle(h);setMsg('');setErr('');
      if(f)loadFile(f);
      else{recordingFile.current=null;playTried.current=null;setFile(null);setSrc(null);setNoPic(false);}
      onAudioFileChange?.(f);
      if(!preserveTimeline){
        const meta=recordingMeta(workR.current.meta,f,null);
        await onSave({meta});
      }
      if(epoch!==audioEpoch.current)return;
      const pending=pendingDuration.current;pendingDuration.current=null;
      if(pending)await persistRecordingDuration(pending.file,pending.d);
      if(epoch===audioEpoch.current)setMsg(f?'ההקלטה הוחלפה. סימוני הזמן נשמרו ללא שינוי.':'ההקלטה נותקה. התמליל והקובץ במחשב נשמרו.');
    }catch(e){if(epoch===audioEpoch.current)setErr('לא הצלחתי להשלים את שינוי שיוך ההקלטה: '+(e.message||e));}
    finally{audioChanging.current=false;if(epoch===audioEpoch.current)setChangingAudio(false);}
  }
  async function openAudio(){
    if(!canEditRecording())return;
    const epoch=audioEpoch.current;
    try{
      if(canPick()){const r=await pickAudio();if(r&&epoch===audioEpoch.current)await changeRecording(r.file,r.handle);}
      else document.getElementById('wsAudioIn').click();
    }catch(e){if(e.name!=='AbortError'&&epoch===audioEpoch.current)setErr(e.message);}
  }
  function detachRecording(){
    if(!canEditRecording(true))return;
    if(window.confirm('לנתק את ההקלטה מהעבודה? התמליל, סימוני הזמן והקובץ במחשב לא יימחקו.'))changeRecording(null);
  }
  async function reopen(){
    const epoch=audioEpoch.current;
    try{const f=await reopenHandle(handle);if(epoch!==audioEpoch.current)return;if(f)loadFile(f);else setErr('הדפדפן לא אישר את הגישה לקובץ. אפשר לפתוח אותו מחדש.');}
    catch(e){if(epoch===audioEpoch.current){setErr('הקובץ לא נמצא במקום שבו היה. צריך לפתוח אותו מחדש.');setHandle(null);}}
  }

  /* ---------- המקום האחרון: הקלטה וסמן, לכל עבודה (בענן, וגם במחשב הזה למקרה שהחלון נסגר) ---------- */
  const lastCaret=useRef(null);
  const {lpKey,here,audioRestored,track,posOut,lastPosOf,savePos,restorePos,workR}=useLastPosition({ed,au,work,onSave,setMsg,focusPct:()=>focusPct(),toLine:(...a)=>toLine(...a)});
  useWorkTimer({work,au,onSave});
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
  const toggle=()=>{const x=a();if(!x||!x.src)return;if(x.paused){const rs=rangesNow();if(rs.length){const t=x.currentTime,at=snapToRanges(rs,t,1,x.duration||0),last=rs[rs.length-1];if(at!==t)x.currentTime=at;else if(last.end!=null&&t>=last.end-0.05)x.currentTime=rs[0].start;}}x.paused?play():pause();};
  // תמלול חלקי: ההשמעה נשארת בין תחילת הטווח לסופו
  const rangeNow=()=>rangeOf(workR.current.meta);
  // כמה קטעים: מה שמחוץ לקטעים מדולג (קדימה לתחילת הקטע הבא, אחורה לסוף הקודם)
  const rangesNow=()=>rangesOf(workR.current.meta);
  const clampT=(t,dir=1)=>{const x=a();return snapToRanges(rangesNow(),Math.max(0,t),dir,(x&&x.duration)||0);};
  const jump=s=>{const x=a();if(x&&x.src)x.currentTime=clampT(Math.min(x.duration||1e9,x.currentTime+s),s<0?-1:1);};
  const seekTo=t=>{const x=a();if(x&&x.src&&t!=null)x.currentTime=clampT(t);};
  const setRange=rows=>{const nm=metaWithRanges(workR.current.meta,rows);if(!nm)return;onSave({meta:nm}).catch(()=>{});
    const rs=rangesOf(nm),x=a();if(rs.length&&x&&x.src){const t=snapToRanges(rs,x.currentTime,1,x.duration||0);if(t!==x.currentTime)x.currentTime=t;}};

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
      const st=SetRef.current;
      if(matches(st,'pedalPlay',e)){e.preventDefault();toggle();}
      else if(matches(st,'pedalBack',e)){e.preventDefault();jump(-(+Pref.current.pedalStep||3));}
      else if(matches(st,'pedalFwd',e)){e.preventDefault();jump(+Pref.current.pedalStep||3);}
    };
    window.addEventListener('keydown',h);return ()=>window.removeEventListener('keydown',h);
    // eslint-disable-next-line
  },[]);
  useEffect(()=>{const x=a();if(!x)return;
    x.preservesPitch=true;x.mozPreservesPitch=true;x.webkitPreservesPitch=true;   // האטה בלי שינוי גובה הקול
    x.playbackRate=effectiveRate(P);},[P.rate,P.slowOn,P.slowRate,src]);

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
  // הדובר של כל פסקה (פסקה בלי תווית יורשת מהקודמת), נשמר כל עוד חותמות הזמן לא השתנו
  function spkOfPara(p){let q=p;while(q){const b=q.querySelector&&q.querySelector('b.sp');if(b){const n=b.textContent.replace(/:\s*$/,'').trim();if(n)return n;}q=q.previousElementSibling;}return '';}
  function spks(){const T=times();if(spkCache.current&&spkCache.current.T===T)return spkCache.current.arr;const arr=T.ps.map(spkOfPara);spkCache.current={T,arr};return arr;}
  const curIdx=()=>{const {ps}=times();return nowP.current?ps.indexOf(nowP.current):-1;};
  // קפיצה לתור הבא או הקודם של אותו דובר (של הנבחר, ואם אין בחירה של זה שמדבר עכשיו)
  function jumpTurn(dir){
    const arr=spks(),cur=curIdx(),name=(soloR.current&&soloR.current.name)||nowSpk;
    if(!name){setMsg('אין דובר מזוהה בנקודה הזאת.');return;}
    const i=dir>0?nextTurn(arr,cur,name):prevTurn(arr,cur,name);
    if(i<0){setMsg(dir>0?'אין עוד קטעים של '+name+' אחרי הנקודה הזאת.':'אין קטע קודם של '+name+'.');return;}
    seekTo(times().ts[i]);
  }
  function toggleSolo(name){
    if(solo&&(!name||solo.name===name)){setSolo(null);setMsg('חזרנו לשמוע את כולם.');return;}
    const n=name||nowSpk;if(!n){setMsg('אין דובר מזוהה בנקודה הזאת.');return;}
    setSolo({name:n,mode:(solo&&solo.mode)||'skip'});
  }
  function onTime(){
    const x=a();if(!x)return;setCur(x.currentTime);
    {const rs=rangesNow();if(rs.length&&!x.paused){
      const t=x.currentTime,last=rs[rs.length-1];
      if(last.end!=null&&t>=last.end){x.pause();x.currentTime=last.end;setMsg('ההשמעה נעצרה בסוף הטווח האחרון שהוגדר לתמלול');}
      else{const at=snapToRanges(rs,t,1,x.duration||0);if(at>t+0.02)x.currentTime=at;}}}
    if(audioRestored.current&&here.current)here.current.t=+x.currentTime.toFixed(1);
    const {ps,ts}=times();
    let i=-1;for(let k=0;k<ts.length;k++){if(ts[k]<=x.currentTime+0.05)i=k;else break;}
    const p=ps[i]||null;
    if(soloR.current&&!x.paused&&i>=0){
      const act=soloAction(spks(),i,soloR.current);
      if(act.type==='jump'){const t=times().ts[act.index];if(t!=null&&t>x.currentTime){x.currentTime=clampT(t);return;}}
      else if(act.type==='end'){x.pause();setMsg('אין עוד קטעים של '+soloR.current.name+'.');return;}
    }
    updateHilite(x,p,false);
    if(p!==nowP.current){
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
      {let q=p,n='';while(q&&!n){const b=q.querySelector&&q.querySelector('b.sp');if(b)n=b.textContent.replace(/:\s*$/,'').trim();else q=q.previousElementSibling;}setNowSpk(n);}
    }
  }
  // הזמן של נקודה בתוך פסקה, לפי החלק היחסי של הטקסט
  // חותמות הזמן של כל השורות בפלט המקורי. כשכמה שורות אוחדו לפסקה אחת, הן נותנות נקודות עיגון בתוכה
  const rawSegs=useRef(null);
  function segs(){
    if(rawSegs.current)return rawSegs.current;
    const raw=work.raw||'';const times=raw.split('\n').map(tsSeconds);
    return (rawSegs.current=parseLines(raw,times).filter(l=>l.t!=null).map(l=>({t:l.t,len:weight(l.content||'')+1})));
  }
  // ההפך מ-timeAt: איזה חלק מהפסקה (0..1) הושמע בזמן t, לפי אותן נקודות עיגון
  // נקודות עיגון בתוך פסקה: [חלק יחסי 0..1, זמן]. מהשורות המקוריות ומהסימונים הידניים (data-a) שליאת הוסיפה
  function anchorPts(p,t0,t1){
    const inP=segs().filter(x=>x.t>=t0&&x.t<t1);
    const raw=[];
    if(inP.length>1){
      const tot=inP.reduce((a,x)=>a+x.len,0);let acc=0;
      inP.forEach(x=>{raw.push([acc/tot,x.t]);acc+=x.len;});
    }
    return mergeAnchors(raw,p.getAttribute('data-a'),t0,t1);
  }
  function fracAt(p,t){
    const {ps,ts,end}=times();const i=ps.indexOf(p);if(i<0)return null;
    const t0=ts[i],t1=i+1<ts.length?ts[i+1]:(end||t0+10);
    if(!(t1>t0))return 0;
    return fracFromTime(anchorPts(p,t0,t1),t,t0,t1);
  }
  const hiAt=useRef(0);
  function updateHilite(x,p,force){
    if(!hiSupported())return;
    if(!p||Pref.current.wordHi===false){setHilite(null);return;}
    const now=Date.now();if(!force&&now-hiAt.current<150)return;hiAt.current=now;
    const f=fracAt(p,x.currentTime);
    setHilite(f==null?null:wordRangeAt(p,f,3));
  }
  // סימון ידני: "המילה שבה הסמן נשמעת עכשיו בהקלטה". מתקן את ההערכה של ההדגשה והקפיצות בתוך הפסקה
  const lastClick=useRef(null);   // הזמן בהקלטה ברגע הלחיצה, לפני שלחיצה-מקפיצה הזיזה אותו
  const refreshAnchorMarks=useCallback(()=>{
    if(!hiSupported()||!ed.current)return;
    const rs=[];
    ed.current.querySelectorAll('p[data-a]').forEach(p=>parseManual(p.getAttribute('data-a')).forEach(([r])=>{const g=wordRangeAt(p,r,1);if(g)rs.push(g);}));
    setAnchorMarks(rs);
  },[]);
  refreshAnchorMarksR.current=refreshAnchorMarks;
  function markPos(clear){
    const x=a();const sel=getSelection();
    if(!sel.rangeCount||!ed.current.contains(sel.anchorNode)){setMsg('שימי את הסמן במילה בתמליל, ואז לחצי שוב.');return;}
    const r=sel.getRangeAt(0);const p=paraOf(r.startContainer,ed.current);if(!p)return;
    if(clear){p.removeAttribute('data-a');timesCache.current=null;dirty();refreshAnchorMarks();setMsg('הסימונים הידניים בפסקה הזו נמחקו.');updateHilite(x,p,true);return;}
    if(!x||!x.src){setMsg('אין הקלטה פתוחה.');return;}
    const body=bodyText(p),before=textBefore(p,r.startContainer,r.startOffset);
    const all=weight(body)||1,f=Math.min(1,weight(snapToWordStart(before,body.slice(before.length)))/all);
    if(!(f>0&&f<1)){setMsg('הסימון הידני הוא לנקודה בתוך הפסקה, לא בתחילתה או בסופה. שימי את הסמן באמצע הפסקה.');return;}
    // אם הסמן הונח בלחיצה שהקפיצה את ההקלטה, הזמן שנשמע הוא זה שלפני הקפיצה (אחרת הסימון רק חוזר על ההערכה הישנה)
    const lc=lastClick.current;
    const fromClick=lc&&lc.p===p&&lc.node===r.startContainer&&lc.off===r.startOffset&&Date.now()-lc.at<30000;
    const tm=fromClick?lc.t:x.currentTime;
    const {ps,ts,end}=times();const i=ps.indexOf(p);
    const t0=ts[i],t1=i+1<ts.length?ts[i+1]:(end||t0+10);
    if(tm<t0-0.5||tm>t1+0.5){setMsg('ההקלטה עכשיו ב-'+fmtTime(tm,true)+', מחוץ לפסקה הזו ('+fmtTime(t0,true)+' עד '+fmtTime(t1,true)+'). השמיעי את הפסקה ושימי את הסמן במילה שנשמעת.');return;}
    p.setAttribute('data-a',addManual(p.getAttribute('data-a'),f,tm));
    dirty();refreshAnchorMarks();updateHilite(x,p,true);
    const w=(body.slice(before.length).match(/^\S*/)||[''])[0]||(before.match(/\S+$/)||[''])[0];
    setMsg('נשמר ✓ המילה "'+w+'" נשמעת ב-'+fmtTime(tm,true)+'. היא מסומנת בקו מקווקו, וההדגשה והקפיצות בפסקה מיושרות לפי זה.');
  }
  function timeAt(p,container,offset){
    const {ps,ts,end}=times();const i=ps.indexOf(p);if(i<0)return null;
    const t0=ts[i],t1=i+1<ts.length?ts[i+1]:(end||t0+10);
    if(container==null)return t0;
    const body=bodyText(p),before=textBefore(p,container,offset);
    const all=weight(body)||1,f=Math.min(1,weight(snapToWordStart(before,body.slice(before.length)))/all);
    return timeFromFrac(anchorPts(p,t0,t1),f,t0,t1);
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
    // הקיצורים הניתנים לשינוי: lib/shortcuts.js, ומסך "קיצורי מקלדת" בהגדרות
    const sc=id=>matches(settings,id,e);
    if(sc('nameSpeaker')){e.preventDefault();askName();return;}
    if(sc('fixBack')){e.preventDefault();openFix();return;}
    if(sc('markUnsure')){e.preventDefault();markParas('unsure');return;}
    if(sc('markVerified')){e.preventDefault();markParas('ver');return;}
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
    if(sc('visualNote')){e.preventDefault();openVisual();return;}
    if(sc('note')){e.preventDefault();note.start();return;}
    // Ctrl+4 (או F8): הוספת ערך להחלפה האוטומטית מהמילה שלפני הסמן
    if(sc('ac')){e.preventDefault();acPop.start();return;}
    if(sc('teach')){e.preventDefault();teach.start();return;}
    // Alt+1..9: תגית לפי המספר שלה ברשימה
    if(e.altKey&&!e.ctrlKey&&/^Digit[1-9]$/.test(e.code)){const t=allTags[+e.code.slice(5)-1];if(t){e.preventDefault();insertTag(t,tags.block.includes(t));recount();dirty();}return;}
    const tr=typingOf(settings);
    if(typingBeforeKey(e,tr))return;
    if(isTrigger(e)){if(settings.autocorrectOn!==false)autoCorrectAtCaret(ac.map);typingAfterWord(e,tr,learnStyle);}
    const sel=getSelection();if(!sel.rangeCount)return;
    const r=sel.getRangeAt(0);
    const p=paraOf(r.startContainer,ed.current);
    const kctx={ed,spRef,setSpeakers,navSnap,lastTab,recount,dirty,setMsg,splitAt,splitCont,applyCode,atTextStart,tr,agenda:(workR.current.meta||{}).recAgenda};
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
  // הסבר קצר בריחוף על סימון, כדי שיהיה ברור מה הקו המקווקו
  function markHint(e){
    const m=e.target.closest&&e.target.closest('mark');if(!m||m.title)return;
    const c=m.classList;
    m.title=c.contains('lrn-f')?'סימון סגול מקווקו: ביטוי שבעבר תיקנת, והמערכת לא החליפה אותו לבד אלא סימנה לבדיקה. לחצי כדי לראות מה נלמד, ולהחליט אם לתקן.'
      :c.contains('lrn-a')?'קו ירוק רציף: המערכת החליפה כאן אוטומטית לפי מה שלמדה ממך. לחצי כדי לראות ולבטל אם צריך.'
      :c.contains('spf')?'קו ירוק מקווקו: שם, פועל או דובר שהמערכת תיקנה. כדאי להעיף מבט.'
      :c.contains('gen')?'קו אדום מקווקו: חשד לאי התאמה במין דקדוקי (זכר או נקבה).'
      :c.contains('kw')?'קו אדום: מילה או ביטוי שסימנת לבדיקה.':'מקום שכדאי להסתכל עליו.';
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
    if(p){const t=timeAt(p,r.startContainer,r.startOffset);if(t!=null){lastClick.current=a()?{p,node:r.startContainer,off:r.startOffset,t:a().currentTime,at:Date.now()}:null;seekTo(Math.max(0,t-WORD_LEAD));}}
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
  // סרטון בחלון צף (כמו דפי המקליט): גוררים מהכותרת, מושכים את הפינה להגדלה. המקום והגודל נשמרים.
  const [vBox,setVBox]=useState(null);
  const VW={s:240,m:360,l:560};
  const vbox0=vBox||{x:P.vx==null?16:+P.vx,y:P.vy==null?110:+P.vy,w:+P.vw||VW[P.videoSize||'m']||360};
  const vbox=typeof innerWidth==='undefined'?vbox0:{...vbox0,w:Math.min(vbox0.w,innerWidth-8),x:Math.max(0,Math.min(vbox0.x,innerWidth-Math.min(vbox0.w,innerWidth-8))),y:Math.max(0,Math.min(vbox0.y,innerHeight-60))};
  function dragVid(e){
    if(e.target.closest('button'))return;
    e.preventDefault();
    const sx=e.clientX,sy=e.clientY,o=vbox;
    const nb=ev=>({...o,x:Math.max(0,Math.min(innerWidth-80,o.x+ev.clientX-sx)),y:Math.max(0,Math.min(innerHeight-40,o.y+ev.clientY-sy))});
    const mv=ev=>setVBox(nb(ev));
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);
      const b=nb(ev);setVBox(null);setPlayerP({vx:b.x,vy:b.y,vw:b.w});};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);
  }
  // החלון הצף מצויר ישירות ב-body: אחרת הוא נתקע בתוך החלק העליון (זום/שכבות) ונחבא מתחת לסרגל העליון
  const portalTo=el=>typeof document==='undefined'?null:createPortal(el,document.body);
  const VH=26;   // גובה כותרת החלון הצף
  const vAspect=()=>{const m=au.current;return m&&m.videoWidth&&m.videoHeight?m.videoWidth/m.videoHeight:16/9;};
  const vMaxW=()=>Math.max(120,Math.min(innerWidth-8,(innerHeight-8-VH)*vAspect()));
  const saveV=b=>setPlayerP({vx:Math.round(b.x),vy:Math.round(b.y),vw:Math.round(b.w)});
  // שינוי גודל מכל צד ומכל פינה, תמיד באותו יחס מידות. הצד הנגדי נשאר במקומו
  function resizeVid(dir){return e=>{
    e.preventDefault();e.stopPropagation();
    const sx=e.clientX,sy=e.clientY,o=vbox,a=vAspect(),oh=o.w/a+VH;
    const nb=ev=>{
      const dx=ev.clientX-sx,dy=ev.clientY-sy;
      let w;
      if(dir.includes('e'))w=o.w+dx;else if(dir.includes('w'))w=o.w-dx;
      else w=((dir==='s'?oh+dy:oh-dy)-VH)*a;
      w=Math.max(120,Math.min(vMaxW(),w));
      const h=w/a+VH;
      return {w,x:dir.includes('w')?o.x+o.w-w:o.x,y:dir.includes('n')?o.y+oh-h:o.y};
    };
    const mv=ev=>setVBox(nb(ev));
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);const b=nb(ev);setVBox(null);saveV(b);};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);
  };}
  // כפתורי גודל מהירים
  function sizeVid(w){
    w=Math.max(120,Math.min(vMaxW(),Math.round(w)));const h=w/vAspect()+VH;
    saveV({w,x:Math.max(0,Math.min(innerWidth-w,vbox.x)),y:Math.max(0,Math.min(innerHeight-h,vbox.y))});
  }
  const fillVid=()=>sizeVid((innerHeight*0.85-VH)*vAspect());
  // גודל החלק העליון (נגן וכפתורים): גוררים את הפס שמתחתיו והכל מוקטן או מוגדל יחד, כמקשה אחת.
  // לחיצה כפולה מחזירה לגודל רגיל
  const [topDrag,setTopDrag]=useState(null);
  const topS=topDrag??(P.topScale?+P.topScale:null);
  function dragTop(e){
    e.preventDefault();
    const pl=e.currentTarget.previousElementSibling;const r=pl.getBoundingClientRect();
    const natural=r.height/(topS||1);
    const sc=y=>Math.max(0.5,Math.min(1.3,Math.round((y-r.top)/natural*100)/100));
    const mv=ev=>setTopDrag(sc(ev.clientY));
    const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);setTopDrag(null);setPlayerP({topScale:sc(ev.clientY)});};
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

  // תמליל של קובץ המשך שנעשה בנפרד: החותמות בו מתחילות מ-0 של הקובץ שלו. מוסיפים להן את תחילת החלק בציר המשותף
  function alignPartText(start,label){
    const root=ed.current;if(!root)return;
    const ps=[...root.querySelectorAll('p')];
    const tOf=p=>p.dataset.t!=null&&p.dataset.t!==''?+p.dataset.t:null;
    let from=-1,mx=-1;
    for(let i=0;i<ps.length;i++){const t=tOf(ps[i]);if(t==null)continue;if(mx>=0&&t<mx-30){from=i;break;}mx=Math.max(mx,t);}
    let how='זיהיתי שהחותמות בתמליל מתחילות מחדש';
    if(from<0){
      const sel=getSelection(),n=sel&&sel.rangeCount&&sel.anchorNode,el=n&&(n.nodeType===1?n:n.parentElement),cp=el&&el.closest&&el.closest('p');
      if(cp&&root.contains(cp)){from=ps.indexOf(cp);how='לא זיהיתי הפסקה בחותמות, אז לוקחת את השורה שבה הסמן';}
    }
    if(from<0){setMsg('לא מצאתי איפה מתחיל התמליל של '+label+'. מציבים את הסמן בשורה הראשונה שלו וחוזרים ללחוץ.');return;}
    if(!confirm(how+' בשורה '+(from+1)+' (חותמת '+fmtTime(tOf(ps[from])||0,true)+').\nלהוסיף '+fmtTime(start,true)+' (תחילת '+label+') לכל החותמות מהשורה הזו עד סוף התמליל?'))return;
    for(let i=from;i<ps.length;i++){
      const t=tOf(ps[i]);if(t!=null)ps[i].dataset.t=String(Math.round((t+start)*10)/10);
      ps[i].querySelectorAll('span.tm').forEach(m=>{const v=(+m.dataset.s||0)+start;m.dataset.s=v.toFixed(1);m.dataset.l=fmtTime(v,true);m.title='נקודת זמן '+fmtTime(v,true)+'. לחיצה מקפיצה את ההקלטה לכאן';});
    }
    timesCache.current=null;listMarks();dirty();
    setMsg('החותמות הותאמו מהשורה '+(from+1)+'. עכשיו לחיצה על מילה בחלק הזה מקפיצה למקום הנכון.');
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
  function onInput(){find.onEditorInput();lastType.current=Date.now();armIdleNum();if(insertTimeMark())dirty();else if(ed.current.querySelectorAll('span.tm').length!==tmCount.current)listMarks();followCaret();
    if(!ed.current.querySelector('p')&&ed.current.textContent){const p=document.createElement('p');while(ed.current.firstChild)p.appendChild(ed.current.firstChild);ed.current.appendChild(p);}
    dirty();}

  /* ---------- החלפה אוטומטית: הוספה בלי לצאת מהמסך ---------- */
  const ac=useAutocorrect();
  /* ---------- חיפוש והחלפה (Ctrl+H): components/work/FindBar.js ---------- */
  const find=useFindReplace({ed,dirty,recount,settings});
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

  /* ---------- דגימת קול, אימות, תיקון לאחור (F10), זיהוי חכם: components/work/speakers/ ---------- */
  const smartLines=()=>smartLinesOf(ed);
  const {vs,refreshSamples,sampleAction,playSample}=useSamples({ed,au,src,dur,workId:work.id,speakers,spRef,setSpeakers,dirty,setMsg});
  const {verTargets,verifyFor,unverify}=useVerify({ed,selRange,lastCaret,spRef,snapSp,recount,dirty,setMsg});
  // קליק ימני על שם הדובר או על מספר השורה של פסקה: תפריט סימון (לא בטוח / מאומת). בשאר הפסקה נשאר התפריט הרגיל של הדפדפן
  const [paraMenu,setParaMenu]=useState(null);
  function onParaMenu(e){
    const p=paraOf(e.target,ed.current);if(!p||!spOf(p))return;
    const onName=!!e.target.closest&&!!e.target.closest('b.sp');
    const r=p.getBoundingClientRect();
    if(!onName&&!(e.target===p&&e.clientX>r.right-150))return;
    e.preventDefault();
    const sr=selRange.current;
    const ps=sr&&ed.current.contains(sr.commonAncestorContainer)&&sr.intersectsNode(p)?[...ed.current.querySelectorAll('p')].filter(q=>spOf(q)&&sr.intersectsNode(q)):[p];
    setParaMenu({x:Math.min(e.clientX,innerWidth-230),y:Math.min(e.clientY,innerHeight-130),ps,count:ps.length,state:ps.every(isUnsure)?'unsure':ps.every(isVerified)?'ver':''});
  }
  const {unsureAction,markParas}=useUnsure({ed,spRef,verTargets,snapSp,recount,dirty,setMsg});
  const spAction2=(i,v)=>{
    if(v&&v.startsWith('samp:'))sampleAction(i,v);
    else if(unsureAction(i,v)){}
    else if(v==='ver')verifyFor(i);
    else if(v==='unver:sel')unverify(verTargets(),'מסומנות');
    else if(v==='unver:sp'){const n=spRef.current[i]&&spRef.current[i].name;unverify([...ed.current.querySelectorAll('p[data-spver]')].filter(p=>spOf(p)&&spOf(p).textContent.replace(/:\s*$/,'')===n),'של '+n);}
    else if(v==='unver:all')unverify([...ed.current.querySelectorAll('p[data-spver]')],'בתמליל');
    else spAction(i,v);
  };
  const {vid,openVoiceId,runVoiceId,closeVoiceId,applyVoiceId,applyCutCompletions,jumpVoiceId,jumpReview,reviewEvidenceForQueue,rememberVoiceSamples,forgetVoiceMemory,forgetStaleVoiceSamples}=useVoiceId({ed,file,dur,getCur:()=>{const x=a();return x&&x.currentTime;},ensureSpeaker,snapSp,recount,dirty,setMsg,spRef,workId:work.id,getEvidenceMeta:()=>workR.current.meta,getMemoryFolder:()=>folderOf(settings,workR.current),workTitle:work.name});
  const {fix,openFix,closeFix,applyFix,similar,applySimilar,closeSimilar}=useFixBack({ed,ensureSpeaker,snapSp,recount,dirty,setMsg,refreshSamples});
  // כל מי שהוקלד כמשתתף (דוברי הלקוח, נוכחים, משתתפים...) מופיע ברשימת הדוברים, גם אם המערכת לא זיהתה שדיבר
  useEffect(()=>{
    const add=missingAttendees(settings,work,spRef.current);if(!add.length)return;
    const cur=spRef.current;const used=new Set(cur.map(x=>x.code));
    const next=[...cur,...add.map((p,k)=>{const code=codeFor(p,used);used.add(code);return {...p,code,color:colorOf(cur.length+k)};})];
    spRef.current=next;setSpeakers(next);dirty();
  // eslint-disable-next-line
  },[settings.folders,work.meta&&work.meta.client,work.meta&&work.meta.vars,kind]);
  const autoHebRef=useRef(false);
  const {rulesPlan, setRulesPlan, rulesUndo, canUndoRules, setCanUndoRules, openRules, verbPlan, setVerbPlan, openVerbs, applyVerbs, applyRules, spellPlan, setSpellPlan, spellBusy, openSpell, punctPlan, setPunctPlan, openPunct, applyPunct, applySpell, undoRules}=useApplyPlans({ed,flush,rules,settings,work,kind,spRef,recount,dirty,setMsg});
  // תמליל AI חדש: בדיקת עברית אוטומטית עם הקשר (כתיב, התאמת מין לפי הדובר). רצה פעם אחת לעבודה, ומציגה רשימה לאישור
  useEffect(()=>{
    if(autoHebRef.current||settings.autoHeb!==true||work.status==='done'||!(work.raw||'').trim()||(work.meta||{}).autoHeb)return;
    const t=setTimeout(()=>{if(!ed.current||autoHebRef.current)return;autoHebRef.current=true;onSave({meta:{...(workR.current.meta||{}),autoHeb:true}}).catch(()=>{});openSpell();},2000);
    return ()=>clearTimeout(t);
  // eslint-disable-next-line
  },[work.id]);
  /* ---------- זיהוי דוברים מחדש (Claude) ---------- */
  const [smartOpen,setSmartOpen]=useState(false);
  // דפי מקליט: חלון צף עם הדפים המקוריים, סימון מקום, ומספר כל דובר בדפים
  const [recOpen,setRecOpen]=useState(false);
  const numOf=s=>{
    if(s.num)return String(s.num);
    const seats=(work.meta&&work.meta.recSeats)||[];
    const nm=(s.name||'').trim(),fl=(s.full||'').trim();
    const hit=seats.find(x=>x.name&&(x.name===nm||x.name===fl||(fl&&fl.includes(x.name))||(nm.length>2&&x.name.includes(nm))));
    return hit?String(hit.num):'';
  };
  // מספר הדובר בדפי המקליט ליד השם בכל שורה בתמליל (תצוגה בלבד, לא נשמר ולא מיוצא)
  useEffect(()=>{
    if(!ed.current)return;
    const by={};speakers.forEach(s=>{const n=numOf(s);by[s.name]=n?(s.code?n+' · '+s.code:n):'';});
    ed.current.querySelectorAll('b.sp').forEach(b=>{const n=by[b.textContent.replace(/:\s*$/,'')];if(n){if(b.dataset.num!==n)b.dataset.num=n;}else if(b.dataset.num)delete b.dataset.num;});
  });
  const setNum=(i,v)=>{v=String(v||'').trim();setSpeakers(sp=>sp.map((x,k)=>k===i?{...x,num:v||undefined}:x));dirty();};
  const markRec=patch=>{const m={...(workR.current.meta||{})};
    if('pos' in patch){if(patch.pos)m.recPos=patch.pos;else delete m.recPos;}
    if('done' in patch){if(patch.done&&patch.done.length)m.recDone=patch.done;else delete m.recDone;}
    onSave({meta:m}).catch(()=>{});};
  const [detailsOpen,setDetailsOpen]=useState(false);
  const {applySmart,quickBusy,quickRedo,clearSpChecks,saveSmartPeople}=useSmart({ed,spRef,setSpeakers,snapSp,recount,dirty,setMsg,flush,settings,setSettings,work,kind,onSave});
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
    const current=spRef.current;
    let sp=current.find(s=>s.name===n);
    if(!sp){const used=new Set(current.map(x=>x.code));sp={name:n,gender:g||'',color:colorOf(current.length)};sp.code=codeFor(sp,used);
      const list=[...current,sp];spRef.current=list;setSpeakers(list);dirty();}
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
    setFold('visual',true);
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

  /* ---------- תיקון חוזר בקבצי הלקוח ---------- */
  const [cross,setCross]=useState(null);           // {fixes,auto}
  const lastFixes=useRef([]);
  async function openCross(){
    flush();
    try{
      const fresh=await fixesFromEdits({baseline:work.baseline,learnedFrom:work.learned_from,paras:readParas(ed.current),settings});
      const all=mergeFixes(lastFixes.current,fresh);lastFixes.current=all;
      if(!all.length){setMsg('עוד לא תיקנת מילים בתמליל הזה, אז אין מה להציע בקבצים האחרים.');return;}
      setCross({fixes:all,auto:false});
    }catch(e){setMsg('הבדיקה בקבצים האחרים נכשלה: '+e.message);}
  }

  /* ---------- סיום ולמידה ---------- */
  const [learnPrev,setLearnPrev]=useState(null);
  async function previewLearn(){
    try{setLearnPrev(await previewLearning({rules,settings,baseline:work.baseline,learnedFrom:work.learned_from,paras:readParas(ed.current)}));}
    catch(e){setMsg('התצוגה נכשלה: '+e.message);}
  }
  // fromExport: למידה אוטומטית אחרי ייצוא (העבודה גמורה), בלי לסמן אותה כסגורה
  async function finish(fromExport){
    if(busy)return;setBusy(true);if(!fromExport)setMsg('');
    try{
      // התיקונים נקראים לפני הלמידה (אחריה "הבסיס" כבר כולל אותם), ומוצעים בקבצים האחרים של הלקוח
      let fresh=[];
      try{fresh=await fixesFromEdits({baseline:work.baseline,learnedFrom:work.learned_from,paras:readParas(ed.current),settings});}catch(e){}
      lastFixes.current=mergeFixes(lastFixes.current,fresh);
      const res=await learnEdits({rules,settings,baseline:work.baseline,learnedFrom:work.learned_from,
        paras:readParas(ed.current),name:work.name,workId:work.id,raw:work.raw,snap:work.meta&&work.meta.spSnap});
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
      if(lastFixes.current.length&&(work.meta||{}).folder)setCross({fixes:lastFixes.current,auto:true});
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
  /* מה מוצג במסך המלא (דוברים, סעיפים, דפי מקליט): הבחירה נשמרת בהגדרות */
  const FS=P.focusShow||{};
  const setFocusShow=patch=>setPlayerP({focusShow:{...FS,...patch}});
  useEffect(()=>{if(focusOn&&FS.rec)setRecOpen(true);},[focusOn]);
  /* זום של אזור הכתיבה, 50%-250%: כפתורים בנגן, Ctrl ו-+/-/0 וגלגלת עם Ctrl */
  const zoom=Math.max(50,Math.min(250,+P.zoom||100));
  const zoomRef=useRef(zoom);zoomRef.current=zoom;
  const setZoom=z=>setPlayerP({zoom:Math.max(50,Math.min(250,Math.round(z/10)*10))});
  const setZoomR=useRef(setZoom);setZoomR.current=setZoom;
  const settingsR=useRef(settings);settingsR.current=settings;
  useEffect(()=>{
    const onKey=e=>{
      const s=settingsR.current;
      if(matches(s,'zoomIn',e)){e.preventDefault();setZoomR.current(zoomRef.current+10);}
      else if(matches(s,'zoomOut',e)){e.preventDefault();setZoomR.current(zoomRef.current-10);}
      else if(matches(s,'zoomReset',e)){e.preventDefault();setZoomR.current(100);}
    };
    const onWheel=e=>{if(!e.ctrlKey||!e.target.closest||!e.target.closest('.ws-page'))return;e.preventDefault();setZoomR.current(zoomRef.current+(e.deltaY<0?10:-10));};
    window.addEventListener('keydown',onKey);window.addEventListener('wheel',onWheel,{passive:false});
    return ()=>{window.removeEventListener('keydown',onKey);window.removeEventListener('wheel',onWheel);};
  },[]);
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
  useEffect(()=>{if(P.wordHi===false)setHilite(null);},[P.wordHi]);
  useEffect(()=>()=>setHilite(null),[]);
  const setPlayerP=patch=>setSettings({player:{...(settings.player||{}),...patch}});
  const fcheck=useFinalCheck({ed,au,src,workId:work.id,workName:work.name,historyModel,settings,setSettings,paraTimes:times,rangesNow,rules,raw:work.raw,baseline:work.baseline,getEvidence:reviewEvidenceForQueue,disableSolo:()=>{soloR.current=null;setSolo(null);},onVerify:p=>{snapSp('אימות מפורש במרכז הבדיקה');setVerified(p,true);recount();dirty();setMsg('אימות דובר נשמר באישורך.');},setMsg});
  const tools=useAudioTools({au,src,volume:P.volume==null?1:+P.volume,mode:P.audioMode||(P.boost?'speech':'off'),spk:gainOf(P.spGain,nowSpk)*soloFactor(solo,nowSpk),bass:clampEq(P.bass),treble:clampEq(P.treble),lvl:clampLvl(P.lvl==null?1:P.lvl),slowOn:!!P.slowOn,setPlayer:setPlayerP});
  // שמע שזוכר את ההקלטה: ההגדרות נשמרות ב-work.meta.aud וחוזרות כשפותחים אותה שוב
  const audLoaded=useRef(null);
  useEffect(()=>{
    const saved=(work.meta&&work.meta.aud)||null;
    audLoaded.current=work.id;
    if(!sameAud(packAud(Pref.current),saved))setPlayerP(unpackAud(saved));
    // eslint-disable-next-line
  },[work.id]);
  const audNow=packAud(P);
  useEffect(()=>{
    if(audLoaded.current!==work.id)return;
    const saved=(workR.current.meta&&workR.current.meta.aud)||null;
    if(sameAud(audNow,saved))return;
    const t=setTimeout(()=>{const m={...(workR.current.meta||{})};if(audNow)m.aud=audNow;else delete m.aud;onSave({meta:m}).catch(()=>{});},1200);
    return ()=>clearTimeout(t);
    // eslint-disable-next-line
  },[JSON.stringify(audNow),work.id]);
  // קיצורי הנגן: לולאה על קטע, הגברת דיבור וניקוי רעשים (ברירות המחדל והכפילויות במסך קיצורי המקלדת)
  const ToolsRef=useRef(tools);ToolsRef.current=tools;
  useEffect(()=>{
    const h=e=>{
      const st=SetRef.current,t=ToolsRef.current,m=(Pref.current.audioMode)||(Pref.current.boost?'speech':'off');
      if(matches(st,'loopA',e)){e.preventDefault();t.setA();}
      else if(matches(st,'loopB',e)){e.preventDefault();t.setB();}
      else if(matches(st,'loopToggle',e)){e.preventDefault();t.toggleLoop();}
      else if(matches(st,'audioSpeech',e)){e.preventDefault();t.setMode(m==='speech'?'off':'speech');}
      else if(matches(st,'markPos',e)){e.preventDefault();markPos(false);}
      else if(matches(st,'markPosClear',e)){e.preventDefault();markPos(true);}
      else if(matches(st,'wordHi',e)){e.preventDefault();const on=Pref.current.wordHi===false;setPlayerP({wordHi:on});setMsg(on?'הדגשת המילה המושמעת פועלת.':'הדגשת המילה המושמעת כבויה.');}
      else if(matches(st,'slowToggle',e)){e.preventDefault();t.toggleSlow();}
      else if(matches(st,'soloToggle',e)){e.preventDefault();toggleSolo();}
      else if(matches(st,'spkNext',e)){e.preventDefault();jumpTurn(1);}
      else if(matches(st,'spkPrev',e)){e.preventDefault();jumpTurn(-1);}
      else if(matches(st,'audioClean',e)){e.preventDefault();t.setMode(m==='clean'?'off':'clean');}
    };
    window.addEventListener('keydown',h);return ()=>window.removeEventListener('keydown',h);
  },[]);
  const isVid=isVideoFile(file);
  const tr=useTracks({au,work,onSave,isVid,setErr});
  const pt=useParts({au,work,onSave,setErr});
  const TrRef=useRef(tr);TrRef.current=tr;
  useEffect(()=>{
    const h=e=>{const st=SetRef.current;
      if(matches(st,'trackNext',e)){e.preventDefault();TrRef.current.cycle(1);}
      else if(matches(st,'trackMain',e)){e.preventDefault();TrRef.current.switchTo('main');}};
    window.addEventListener('keydown',h);return ()=>window.removeEventListener('keydown',h);
  },[]);
  // לחצני הפאנלים בראש המסך: כל לחצן פותח כרטיס בצד. כשכולם סגורים עמודת הצד לא מוצגת
  const [fSec,tSec]=useFold('sections'),[fSp,tSp]=useFold('speakers'),[fTm,tTm]=useFold('tms'),[fRv,tRv]=useFold('review'),[fTg,tTg]=useFold('tags'),[fVi,tVi]=useFold('visual'),[fFi,tFi]=useFold('finish');
  const isMeet=kind==='meeting';
  const panelBtns=[
    isMeet&&{id:'sections',label:'סעיפים',icon:'📑',on:fSec,toggle:tSec,tip:'סעיפי הישיבה'},
    {id:'speakers',label:'דוברים',icon:'👥',on:fSp,toggle:tSp,tip:'טבלת הדוברים, החלפות וזיהוי'},
    {id:'voice',free:1,label:'זיהוי דוברים לפי קול',icon:'🎙',on:!!vid,toggle:openVoiceId,tip:'משווה את הקול בכל פסקה לפסקאות המאומתות ✔ של כל דובר ומציע תיקונים. שום דבר לא משתנה בלי אישור'},
    {id:'recpages',free:1,label:'דפי מקליט',icon:'📄',on:recOpen,toggle:()=>setRecOpen(o=>!o),tip:'דפי המקליט המקוריים בחלון צף'},
    tms.length>0&&{id:'tms',label:'נקודות זמן',icon:'⏱',on:fTm,toggle:tTm,note:tms.length,tip:'נקודות הזמן שסימנת ב-[['},
    {id:'review',label:'לבדיקה',icon:'🔍',on:fRv,toggle:tRv,note:nav.count||null,tip:'סימונים לבדיקה, החלת כללים, שגיאות כתיב'},
    {id:'tags',label:'תגיות',icon:'🏷',on:fTg,toggle:tTg,tip:'תגיות והערות (Alt+1..9)'},
    {id:'visual',label:'הערה חזותית',icon:'👁',on:fVi,toggle:tVi,tip:'הערה חזותית (F7)'},
    {id:'finish',label:'ייצוא וסיום',icon:'📤',on:fFi,toggle:tFi,tip:'ייצוא ל-Word, סיום ולמידה, בדיקה לפני ייצוא'},
  ].filter(Boolean);
  const sideEmpty=focusOn?!((FS.sections&&isMeet&&fSec)||(FS.speakers&&fSp)):!(pre||['sections','speakers','tms','review','tags','visual','finish'].some(id=>(panelBtns.find(b=>b.id===id)||{}).on));
  const Media=isVid?'video':'audio';
  const vsize=P.videoSize||'m';
  const vprops=isVid?{className:'pl-video vs-'+vsize+((noPic||P.hideVideo)?' off':''),playsInline:true,onClick:toggle,title:'לחיצה: הפעלה ועצירה'}:{};
  return (
    <div className={'ws'+(focusOn?' focus':'')+(focusOn&&(FS.speakers||FS.sections)?' fshow':'')+(topS?' has-toph':'')} style={{'--ez':zoom/100,...(topS?{'--tops':topS}:{})}}>
      <PlayerBar auRef={au} setErr={setErr} tools={tools} onVoiceId={openVoiceId} aud={{bass:clampEq(P.bass),treble:clampEq(P.treble),lvl:clampLvl(P.lvl==null?1:P.lvl),slowOn:!!P.slowOn,slowRate:clampSlow(P.slowRate)}} onSlowRate={v=>setPlayerP({slowRate:clampSlow(v)})} spkName={nowSpk} solo={solo} onSolo={toggleSolo} onSoloMode={m=>setSolo(v=>v?{...v,mode:m}:v)} onTurn={jumpTurn} spkGain={gainOf(P.spGain,nowSpk)} onSpkGain={v=>setPlayerP({spGain:withGain(P.spGain,nowSpk,v)})} volume={P.volume==null?1:+P.volume} mode={P.audioMode||(P.boost?'speech':'off')} focus={focusOn} onFocus={()=>setFocus(!focusOn)} zoom={zoom} onZoom={setZoom} focusShow={FS} onFocusShow={setFocusShow} panels={panelBtns} showSections={kind==='meeting'} onRec={()=>setRecOpen(o=>!o)} recOpen={recOpen} work={work} onRename={v=>onSave({name:v}).catch(()=>{})} file={file} pedal={pedal} onConnectPedal={()=>connectPedal().catch(e=>setErr(e.message))}
        saved={saved} src={src} handle={handle} reopen={reopen} openAudio={openAudio} onPickFile={changeRecording} detachRecording={detachRecording} changingAudio={changingAudio} audioRevision={audioRevision}
        cur={cur} dur={dur} playing={playing} jump={jump} toggle={toggle} rate={P.rate||1}
        setRate={v=>setSettings({player:{...(settings.player||{}),rate:v}})} isVideo={isVid&&!noPic} videoSize={vsize} hideVideo={!!P.hideVideo}
        setVideo={patch=>setSettings({player:{...(settings.player||{}),...patch,...(patch.videoSize?{vw:0}:{})}})} seekTo={seekTo} err={err} onRange={setRange}
        tracksUi={<TracksBar tr={tr} pt={src?pt:null} onAlign={alignPartText} mainName={file&&file.name} mainDur={dur}/>}>
        {isVid?portalTo(<div className={'vfloat'+((noPic||P.hideVideo||focusOn)?' off':'')} style={{left:vbox.x,top:vbox.y,width:vbox.w}}>
          <div className="vfloat-h" onPointerDown={dragVid} title="גוררים מכאן כדי להזיז את הסרטון">
            <span>🎬 סרטון</span>
            <span className="vfloat-b">
              <button type="button" onClick={()=>sizeVid(vbox.w*0.8)} title="הקטנה">−</button>
              <button type="button" onClick={()=>sizeVid(vbox.w*1.25)} title="הגדלה">+</button>
              <button type="button" onClick={()=>sizeVid(160)} title="קטנטן">XS</button>
              <button type="button" onClick={()=>sizeVid(280)} title="קטן">S</button>
              <button type="button" onClick={()=>sizeVid(440)} title="בינוני">M</button>
              <button type="button" onClick={()=>sizeVid(680)} title="גדול">L</button>
              <button type="button" onClick={fillVid} title="הכי גדול שנכנס במסך">⛶</button>
            </span>
          </div>
          <Media ref={au} src={tr.activeUrl||pt.partUrl||src||undefined} onEnded={pt.onEnded} preload="auto" {...vprops} onTimeUpdate={onTime} onPlay={()=>setPlaying(true)} onPause={()=>{setPlaying(false);setTimeout(()=>savePos(true),50);}}
          onLoadedMetadata={e=>{if(e.target.videoWidth===0&&isVid)setNoPic(true);if(isFinite(e.target.duration)){setDur(e.target.duration);audioMeta(e.target.duration);}e.target.preservesPitch=true;e.target.playbackRate=effectiveRate(Pref.current);timesCache.current=null;
            if(!audioRestored.current){audioRestored.current=true;const lp=lastPosOf();if(lp&&lp.t&&lp.t<(e.target.duration||1e9))e.target.currentTime=lp.t;{const rs=rangesNow();if(rs.length)e.target.currentTime=snapToRanges(rs,e.target.currentTime,1,e.target.duration||0);}}}}
          onError={onPlayFail}/>
          <div className="vrs vrs-n" onPointerDown={resizeVid('n')}/>
          <div className="vrs vrs-s" onPointerDown={resizeVid('s')}/>
          <div className="vrs vrs-e" onPointerDown={resizeVid('e')}/>
          <div className="vrs vrs-w" onPointerDown={resizeVid('w')}/>
          <div className="vrs vrs-ne" onPointerDown={resizeVid('ne')}/>
          <div className="vrs vrs-nw" onPointerDown={resizeVid('nw')}/>
          <div className="vrs vrs-se" onPointerDown={resizeVid('se')}/>
          <div className="vrs vrs-sw" onPointerDown={resizeVid('sw')}/>
        </div>):
        <Media ref={au} src={tr.activeUrl||pt.partUrl||src||undefined} onEnded={pt.onEnded} preload="auto" {...vprops} onTimeUpdate={onTime} onPlay={()=>setPlaying(true)} onPause={()=>{setPlaying(false);setTimeout(()=>savePos(true),50);}}
          onLoadedMetadata={e=>{if(e.target.videoWidth===0&&isVid)setNoPic(true);if(isFinite(e.target.duration)){setDur(e.target.duration);audioMeta(e.target.duration);}e.target.preservesPitch=true;e.target.playbackRate=effectiveRate(Pref.current);timesCache.current=null;
            if(!audioRestored.current){audioRestored.current=true;const lp=lastPosOf();if(lp&&lp.t&&lp.t<(e.target.duration||1e9))e.target.currentTime=lp.t;{const rs=rangesNow();if(rs.length)e.target.currentTime=snapToRanges(rs,e.target.currentTime,1,e.target.duration||0);}}}}
          onError={onPlayFail}/>}
      </PlayerBar>
      <div className="top-resize" onPointerDown={dragTop} onDoubleClick={()=>setPlayerP({topScale:0})} title="גררי כדי להקטין או להגדיל את כל החלק העליון יחד. לחיצה כפולה: חזרה לגודל רגיל"/>

      <div className={'ws-body'+(sideEmpty?' noside':'')} style={{'--sidew':sideW+'px'}}>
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
              onInput={onInput} onPaste={onPaste} onMouseDown={onMouseDown} onMouseOver={markHint} onClick={onClick} onContextMenu={onParaMenu}/>
            {paraMenu&&<ParaMenu {...paraMenu} onPick={k=>markParas(k,paraMenu.ps)} onClose={()=>setParaMenu(null)}/>}
          </div>
          {(focusPct()>0||lineDrag!=null)&&<div className={'focusline'+(lineDrag!=null?' drag':'')} style={{top:(lineDrag??focusPct())+'%'}}>
            <span className="fl-handle" onPointerDown={dragLine} title="קו הכתיבה: גררי למעלה או למטה">▸</span></div>}
          {styleNote&&<div className="style-note" role="status">
            למדתי: מספר אחרי "{styleNote.word}" נכתב בספרות{styleNote.n?`, ועדכנתי ${styleNote.n} פסקאות בתמליל`:''}.
            <button className="lnk" onClick={undoStyle}>ביטול</button>
            <button className="lnk" onClick={()=>setStyleNote(null)} title="סגירה">✕</button></div>}
        </div>

        <aside className="ws-side">
          {kind==='meeting'&&(!focusOn||FS.sections)&&<SectionsPanel agenda={m0.recAgenda} onAgenda={a=>onSave({meta:{...(workR.current.meta||{}),recAgenda:a}}).catch(()=>{})} heads={heads} active={activeHead} hasAudio={!!src} act={{add:addSection,go:goSection}}/>}
          {(!focusOn||FS.speakers)&&<SpeakersCard numOf={numOf} speakers={speakers} kind={kind} setKind={setKind} counts={counts} verCounts={verCounts} unsureCounts={unsureCounts} roster={roster} canUndoSp={canUndoSp}
            act={{setNum,openRec:()=>setRecOpen(true),swapSpeaker,setCode,renameSpeaker,setGender,spAction:spAction2,openFix,samples:{play:playSample,playing:vs.playing},setFull,undoSp,checkGender,openSmart:()=>{flush();setSmartOpen(true);},openDetails:()=>setDetailsOpen(true),openVoiceId,quickRedo,quickBusy,clearSpChecks,askName,addSpeaker:askNew}}/>}
          {!focusOn&&<>
          <TimeMarksCard tms={tms} goMark={goMark} delMark={delMark}/>
          <ReviewCard nav={nav} np={np} markNav={markNav} nextUnpunct={nextUnpunct} resolveMark={resolveMark} ruleOff={ruleOff} kwOff={kwOff} rulesAct={{cross:openCross,open:openRules,verbs:()=>openVerbs(false),undo:undoRules,canUndo:canUndoRules,spell:openSpell,spellBusy,teach:teach.start,punct:openPunct}}/>
          <TagsCard allTags={allTags} blockCount={tags.block.length} tagClick={tagClick} onNote={note.start}/>
          <VisualCard key={vkey} open={!!vnote} t={vnote&&vnote.t} fmt={VS.format} isVideo={isVid} onOpen={openVisual} onSubmit={submitVisual} onCancel={()=>closeVisual(true)}/>
          {pre&&<PreCheckCard issues={pre.issues} only={pre.only} fromExport={pre.fromExport} onJump={jumpIssue} onKeepRepeat={w=>{const l=repeatKeepList(settings);if(!l.includes(w)){setSettings({repeatKeepAll:[...l,w]});setRepeatKeep({repeatKeepAll:[...l,w]});}setMsg('המילה "'+w+'" נוספה לחריגים: בלי פסיק בין שתי מופעים שלה');}} onRecheck={()=>runPreCheck(pre.fromExport,pre.only)}
            onExport={()=>{flush();setPre(null);goExport&&goExport();}} onClose={()=>setPre(null)}/>}
          <FidelityReview raw={work.raw} baseline={work.baseline}
            getCurrent={()=>[...ed.current.querySelectorAll('p')].map((p,i)=>({row:i,text:bodyText(p),skip:p.classList.contains('tagline'),t:timeAt(p)}))}
            onJump={c=>jumpIssue({i:c.row,at:0,len:0})}/>
          <FinishCard busy={busy} msg={msg} lastLearn={m0.lastLearn} preview={learnPrev} onPreview={previewLearn} onExport={exportClick} onPreCheck={()=>runPreCheck(false)} onFinalCheck={fcheck.start} onPunctSuggest={()=>runPreCheck(false,'academy')}
            onFinish={()=>finish(false)} onReview={()=>{flush();goReview();}}/>
          </>}
        </aside>
      </div>
        {recOpen&&<RecorderPages workId={work.id} pos={m0.recPos} done={m0.recDone} speakers={speakers} numOf={numOf} box={P.recBox} onBox={b=>setPlayerP({recBox:b})} onMark={markRec} onClose={()=>setRecOpen(false)}/>}
        {acPop.el}{teach.el}{note.el}{fcheck.el}
        {vid&&<VoiceIdRun vid={vid} file={file} onBeforePlay={()=>{const x=a();if(x&&x.pause)x.pause();}} onRun={runVoiceId} onApply={applyVoiceId} onApplyCuts={applyCutCompletions} onRemember={rememberVoiceSamples} onForget={forgetVoiceMemory} onForgetStale={forgetStaleVoiceSamples} onJump={jumpVoiceId} onJumpReview={jumpReview} onClose={closeVoiceId}/>}
        {similar&&<SimilarFix name={similar.name} lines={similar.lines} onApply={applySimilar} onClose={closeSimilar}/>}
        {fix&&<FixSpeakerRun lines={fix.lines} speakers={speakers} onApply={applyFix} onClose={closeFix}/>}
        {nameAsk&&<NameSpeaker cur={nameAsk.cur} add={nameAsk.add} speakers={speakers} roster={roster} onAll={nameAll} onThis={nameThis} onAdd={nameAdd} onClose={closeName}/>}
        {verbPlan&&<ApplyRules plan={verbPlan} onApply={applyVerbs} onClose={()=>setVerbPlan(null)} title="התאמת גוף בפעלים"
          hint="הפועל לא מתאים לכינוי שלפניו (למשל: אני יהיה ← אני אהיה, אנחנו יהיה ← אנחנו נהיה). אלה הצעות בלבד (גוף ראשון עתיד נבדק לכל פועל, מול המילון): אפשר להוריד את הסימון ממה שלא נכון. הפעלים שהמערכת מכירה: להיות, לבוא, ללכת, לעשות, לקבל, לדעת, לרצות ועוד." emptyText="לא נמצאו פעלים שלא מתאימים לכינוי ✓"/>}
        {cross&&<CrossFix work={work} fixes={cross.fixes} settings={settings} auto={cross.auto} onClose={()=>setCross(null)}/>}
        {rulesPlan&&<ApplyRules plan={rulesPlan} onApply={applyRules} onClose={()=>setRulesPlan(null)}/>}
        {punctPlan&&<ApplyRules plan={punctPlan} title="פיסוק לפי התיקונים שלי" emptyText="אין כאן הצעות מהלמידה: המערכת עוד לא למדה מספיק מהתיקונים שלך, או שהכול כבר מתאים. כללי האקדמיה (פסיק לפני ו' החיבור, נקודתיים לפני ציטוט) נמצאים בכפתור 'פיסוק לפי האקדמיה' בכרטיס הסיום." hint={`${punctPlan.changes.length} מקומות שבהם, לפי מה שתיקנת בעבודות קודמות, חסר או מיותר פסיק או נקודה. אפשר להוריד את הסימון ממה שלא רוצים.`} emptyText="אין הצעות פיסוק: או שעוד לא נלמד מספיק, או שהכול כבר מתאים ✓" onApply={applyPunct} onClose={()=>setPunctPlan(null)}/>}
        {spellPlan&&<ApplyRules plan={spellPlan} title="הצעות תיקון תמלול (Claude)" onApply={applySpell} onClose={()=>setSpellPlan(null)}/>}
        {detailsOpen&&<MeetingDetails work={work} settings={settings} folder={folderOf(settings,work)} onSave={onSave} onClose={()=>setDetailsOpen(false)}/>}
        {smartOpen&&<SmartRedo work={work} settings={settings} folder={folderOf(settings,work)} speakers={speakers} kind={kind}
          getLines={smartLines} onApply={applySmart} onSavePeople={saveSmartPeople} onClose={()=>setSmartOpen(false)}/>}
    </div>
  );
}
