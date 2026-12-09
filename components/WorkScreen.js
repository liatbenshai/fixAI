'use client';
import {useEffect,useRef,useState,useCallback,useMemo} from 'react';
import {readParas,learnEdits,fmtTime,withCodes,headingOf} from '../lib/doc.js';
import {confidence,ctxLabel} from '../lib/learn.js';
import {parseLines,tsSeconds} from '../lib/engine.js';
import {CODES,colorOf} from '../lib/speakers.js';
import {canPick,pickAudio,reopenHandle,loadHandle,saveHandle,mb} from '../lib/audio.js';
import {autoCorrectAtCaret,isTrigger,useAutocorrect,upsertAutocorrect,wordAtCaret} from '../lib/autocorrect.js';
import {typingBeforeKey,typingAfterWord,numbersOnLeave,typingOf,tagsOf,insertTag,endsWithMark,applyNumStyles,undoNumStyles} from '../lib/typing.js';
import {numStylesOf} from '../lib/numbers.js';
import {putDraft,getDraft,delDraft} from '../lib/draft.js';
import {findAll,replaceRange,paint,clearPaint} from '../lib/findreplace.js';
import {listTemplates,templateIdFor} from '../lib/templates.js';
import {exportWord} from '../lib/export.js';
import FieldsForm,{useTemplateFields} from './FieldsForm.js';
import {varsFor} from '../lib/fields.js';
import {updateRule} from '../lib/db.js';
import {genderHits} from '../lib/gender.js';
import {shortOf,kindOf,fullNamesFor} from '../lib/names.js';
import {orderOf,folderOf,baseName} from '../lib/folders.js';
import {onPedal,onPedalStatus,autoConnectPedal,connectPedal,pedalSupported,DEFAULT_PLAYER} from '../lib/pedal.js';

const MARK_SEL='mark.lrn-a,mark.lrn-f,mark.kw,mark.gen';
// מספרי השורות: נכתבים ב-data-n ולא במונה של CSS, כי המונה מאט כל הקשה בתמליל של כמה שעות
function renumber(root){
  if(!root)return;let n=0;
  for(let el=root.firstElementChild;el;el=el.nextElementSibling){
    if(el.nodeName!=='P')continue;const v=String(++n);
    if(el.getAttribute('data-n')!==v)el.setAttribute('data-n',v);
  }
}
const cleanHtml=h=>h.replace(/ data-n="\d*"/g,'').replace(/ class="now"/g,'').replace(/ cur"/g,'"').replace(/ class="cur"/g,'');

/* ---------- עזרים לעריכה ---------- */
function paraOf(node,root){
  while(node&&node!==root){if(node.nodeName==='P')return node;node=node.parentNode;}
  return null;
}
function spOf(p){return p.querySelector('b.sp');}
function textBefore(p,container,offset){
  const r=document.createRange();r.selectNodeContents(p);r.setEnd(container,offset);
  const s=r.toString(),b=spOf(p);
  return b&&s.startsWith(b.textContent)?s.slice(b.textContent.length):s;
}
function textAfter(p,container,offset){
  const r=document.createRange();r.selectNodeContents(p);r.setStart(container,offset);return r.toString();
}
function bodyText(p){const b=spOf(p);const s=p.textContent;return b?s.slice(b.textContent.length):s;}
// מנקה רווחים בתחילת הפסקה (שם הדובר עומד בעמודה משלו, כך שאין צורך ברווח)
function tidyLead(p){
  p.normalize();
  const b=spOf(p);
  let n=b?b.nextSibling:p.firstChild;
  while(n){
    if(n.nodeType===3){
      const t=n.data.replace(/^[\s ]+/,'');
      if(t){n.data=t;break;}
      const nx=n.nextSibling;n.remove();n=nx;continue;
    }
    break;
  }
  p.normalize();
}
function caretToStart(p){
  const b=spOf(p);
  const n=b?b.nextSibling:p.firstChild;
  const r=document.createRange();
  if(n&&n.nodeType===3&&(n.data.length||n.nextSibling))r.setStart(n,0);
  else{
    // פסקה בלי טקסט: הסמן נכנס לפני <br>, אחרת הדפדפן מקפיץ אותו לפסקה הקודמת
    let br=[...p.childNodes].find(x=>x.nodeName==='BR');
    if(!br){br=document.createElement('br');p.appendChild(br);}
    r.setStart(p,[...p.childNodes].indexOf(br));
  }
  r.collapse(true);
  const s=getSelection();s.removeAllRanges();s.addRange(r);
}
// מאחד רווחים כפולים שנוצרו בחיבור פסקאות
function tidyInner(p){
  p.normalize();
  const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n,prevSpace=false;
  while((n=w.nextNode())){
    let t=n.data.replace(/[  ]{2,}/g,' ');
    if(prevSpace)t=t.replace(/^ /,'');
    n.data=t;if(t)prevSpace=/ $/.test(t);
  }
}
// כמה תווים יש מתחילת הפסקה עד הסמן (כולל שם הדובר)
function caretOffsetIn(p){
  const sel=getSelection();if(!sel.rangeCount)return 0;
  const r=document.createRange();r.setStart(p,0);
  try{r.setEnd(sel.getRangeAt(0).startContainer,sel.getRangeAt(0).startOffset);}catch(e){return 0;}
  return r.toString().length;
}
// מציב את הסמן אחרי k תווים מתחילת הפסקה (כולל שם הדובר)
function caretAtOffset(p,k){
  const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n,left=k,last=null;
  while((n=w.nextNode())){
    last=n;
    if(left<=n.data.length&&!(n.parentNode&&n.parentNode.classList&&n.parentNode.classList.contains('sp'))){
      const r=document.createRange();r.setStart(n,Math.max(0,left));r.collapse(true);
      const s=getSelection();s.removeAllRanges();s.addRange(r);return;
    }
    left-=n.data.length;
  }
  if(last){const r=document.createRange();r.setStart(last,last.data.length);r.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(r);}
}
function setSpeakerOn(p,sp){
  const old=spOf(p);if(old)old.remove();
  p.classList.remove('tagline','h1','h2');
  if(sp){
    const b=document.createElement('b');
    b.className='sp';b.contentEditable='false';b.style.color=sp.color||'';b.textContent=sp.name+':';
    p.insertBefore(b,p.firstChild);
  }
  tidyLead(p);
}

export default function WorkScreen({work,rules,settings,setSettings,refreshRules,audioFile,onSave,goReview}){
  const ed=useRef(null),au=useRef(null);
  const P={...DEFAULT_PLAYER,...(settings.player||{})};
  const Pref=useRef(P);Pref.current=P;
  const [speakers,setSpeakers]=useState(()=>withCodes(work.speakers||[]));
  const spRef=useRef(speakers);spRef.current=speakers;
  const [counts,setCounts]=useState({});
  const [src,setSrc]=useState(null);
  const [file,setFile]=useState(null);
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
  },[flush]);
  const recount=useCallback(()=>{
    const c={};ed.current&&ed.current.querySelectorAll('b.sp').forEach(b=>{const n=b.textContent.replace(/:\s*$/,'');c[n]=(c[n]||0)+1;});
    setCounts(c);
  },[]);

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
    setFile(f);setSrc(URL.createObjectURL(f));setErr('');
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
  const lpKey='timlul-pos-'+work.id;
  const posSaved=useRef(0),audioRestored=useRef(false);
  // המקום הידוע האחרון נשמר כל הזמן ב-ref, כי ביציאה מהמסך העורך והנגן כבר לא קיימים
  const here=useRef(null);
  function track(){
    const prev=here.current||lastPosOf()||{};
    const pos={t:prev.t||0,p:prev.p,o:prev.o};
    const x=au.current;if(x&&x.src&&x.readyState>0&&audioRestored.current)pos.t=+x.currentTime.toFixed(1);
    const sel=getSelection();
    if(ed.current&&sel.rangeCount&&ed.current.contains(sel.anchorNode)){
      const p=paraOf(sel.anchorNode,ed.current);
      // מספר הפסקה מחושב רק כששומרים (בקובץ ארוך זה סורק את כל המסמך)
      if(p){pos.el=p;pos.o=caretOffsetIn(p);}
    }
    here.current=pos;
  }
  const posOut=h=>{const {el,...o}=h||{};if(el&&ed.current){const i=[...ed.current.querySelectorAll('p')].indexOf(el);if(i>=0)o.p=i;}return o;};
  function currentPos(){track();return {...posOut(here.current),at:Date.now()};}
  function lastPosOf(){
    let loc=null;try{loc=JSON.parse(localStorage.getItem(lpKey));}catch(e){}
    const cloud=work.meta&&work.meta.lastPos;
    return [loc,cloud].filter(Boolean).sort((x,y)=>(y.at||0)-(x.at||0))[0]||null;
  }
  const workR=useRef(work);workR.current=work;
  function savePos(toCloud,force){
    const pos=currentPos();
    try{localStorage.setItem(lpKey,JSON.stringify(pos));}catch(e){}
    if(toCloud&&(force||Date.now()-posSaved.current>3000)){posSaved.current=Date.now();
      onSave({meta:{...(workR.current.meta||{}),lastPos:pos}}).catch(()=>{});}
  }
  useEffect(()=>{
    const onSel=()=>{const g=getSelection();if(ed.current&&g.rangeCount&&ed.current.contains(g.anchorNode)){track();selRange.current=g.isCollapsed?null:g.getRangeAt(0).cloneRange();}};
    document.addEventListener('selectionchange',onSel);
    // שמירה במחשב הזה כל כמה שניות, למקרה שהחלון נסגר פתאום
    const iv=setInterval(()=>{if(here.current)try{localStorage.setItem(lpKey,JSON.stringify({...posOut(here.current),at:Date.now()}));}catch(e){}},5000);
    return()=>{document.removeEventListener('selectionchange',onSel);clearInterval(iv);};
    // eslint-disable-next-line
  },[work.id]);
  function restorePos(){
    const lp=lastPosOf();if(!lp)return;
    here.current={t:lp.t||0,p:lp.p,o:lp.o};
    const ps=ed.current.querySelectorAll('p');const p=ps[Math.min(lp.p??-1,ps.length-1)];
    if(p&&lp.p!=null){
      ed.current.focus({preventScroll:true});caretAtOffset(p,lp.o||0);
      requestAnimationFrame(()=>{if(focusPct())toLine(p.getBoundingClientRect().top,false);else p.scrollIntoView({block:'center'});});
      p.classList.add('flash');setTimeout(()=>p.classList.remove('flash'),1500);
    }
    if(lp.t)setMsg('חזרת למקום שבו עצרת'+(lp.t?' ('+fmtTime(lp.t,true)+' בהקלטה)':'')+'.');
  }

  /* ---------- נגן ---------- */
  const a=()=>au.current;
  const play=()=>{const x=a();if(x&&x.src)x.play().catch(()=>{});};
  const pause=()=>{const x=a();if(!x||x.paused)return;x.pause();x.currentTime=Math.max(0,x.currentTime-(+Pref.current.backOnPause||0));};
  const toggle=()=>{const x=a();if(!x||!x.src)return;x.paused?play():pause();};
  const jump=s=>{const x=a();if(x&&x.src)x.currentTime=Math.max(0,Math.min(x.duration||1e9,x.currentTime+s));};
  const seekTo=t=>{const x=a();if(x&&x.src&&t!=null)x.currentTime=Math.max(0,t);};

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
    if(audioRestored.current&&here.current)here.current.t=+x.currentTime.toFixed(1);
    const {ps,ts}=times();
    let i=-1;for(let k=0;k<ts.length;k++){if(ts[k]<=x.currentTime+0.05)i=k;else break;}
    const p=ps[i]||null;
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
    setSpeakerOn(target,sp);caretToStart(target);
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
    // Ctrl+4 (או F8): הוספת ערך להחלפה האוטומטית מהמילה שלפני הסמן
    if(e.key==='F8'||(e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.code==='Digit4')){e.preventDefault();startAcAdd();return;}
    // Alt+1..9: תגית לפי המספר שלה ברשימה
    if(e.altKey&&!e.ctrlKey&&/^Digit[1-9]$/.test(e.code)){const t=allTags[+e.code.slice(5)-1];if(t){e.preventDefault();insertTag(t,tags.block.includes(t));recount();dirty();}return;}
    const tr=typingOf(settings);
    if(typingBeforeKey(e,tr))return;
    if(isTrigger(e)){if(settings.autocorrectOn!==false)autoCorrectAtCaret(ac.map);typingAfterWord(e,tr,learnStyle);}
    const sel=getSelection();if(!sel.rangeCount)return;
    const r=sel.getRangeAt(0);
    const p=paraOf(r.startContainer,ed.current);
    if(e.key==='Tab'){
      e.preventDefault();
      if(!p||!r.collapsed)return;
      // Tab פעמיים: פסקה חדשה של אותו דובר (המשך)
      const now=Date.now();
      if(now-lastTab.current<700){lastTab.current=0;splitCont(p,r.startContainer,r.startOffset);return;}
      const n=r.startContainer,o=r.startOffset;
      // שם ואז Tab, בפסקה שיש בה רק את השם: הדובר הזה לפסקה. שם חדש נוסף לרשימת הדוברים עם אות פנויה
      {
        const body=textBefore(p,n,o).replace(/\u00a0/g,' ').trim();
        // "סעיף 1" ואז Tab: זה סעיף, לא דובר. מוסיפים נקודתיים, וממשיכים לכתוב את שם הסעיף (Enter הופך לכותרת)
        if(/^(?:ו?[בל]?)(?:סעיף|החלטה)(?:\s|$)/.test(body)&&!textAfter(p,n,o).trim()){
          lastTab.current=0;
          const tail=textBefore(p,n,o).replace(/\u00a0/g,' ');
          document.execCommand('insertText',false,/:\s*$/.test(tail)?'':(/\s$/.test(tail)?': ':': '));
          dirty();return;
        }
        if(body.length>=2&&!/\d/.test(body)&&!textAfter(p,n,o).trim()&&body.length<=30&&body.split(/\s+/).length<=4&&!/[.,?!:;()]/.test(body)&&!spRef.current.some(x=>x.code===body)&&!spRef.current.some(x=>x.code&&x.code===body.split(/\s+/).pop())
          &&!(navSnap.current&&navSnap.current.p===p&&p.textContent.length===navSnap.current.text.length+1&&spRef.current.some(x=>x.code===body.slice(-1)))){
          lastTab.current=0;navSnap.current=null;
          let sp=spRef.current.find(x=>x.name===body);let added=false;
          if(!sp){
            const list=spRef.current;
            sp={name:body,gender:'',code:CODES.find(c=>!list.some(x=>x.code===c))||'',color:colorOf(list.length)};
            spRef.current=[...list,sp];setSpeakers(spRef.current);added=true;
          }
          const b=spOf(p);[...p.childNodes].forEach(c=>{if(c!==b)c.remove();});
          p.classList.remove('tagline','h1','h2');
          setSpeakerOn(p,sp);p.appendChild(document.createElement('br'));caretToStart(p);recount();dirty();
          if(added)setMsg(`נוסף דובר חדש: "${sp.name}"${sp.code?`, האות שלו ${sp.code}`:''}.`);
          return;
        }
      }
      // הדובר לפי האות שלו (אפשר לשנות אותה בלוח הדוברים)
      const ch=n.nodeType===3&&o>=1?n.data[o-1]:'',prev=n.nodeType===3&&o>=2?n.data[o-2]:'';
      const sp=ch&&spRef.current.find(x=>x.code===ch);
      const ns0=navSnap.current;
      const navCase=!!(sp&&ns0&&ns0.p===p&&p.textContent.length===ns0.text.length+1&&spOf(p));
      if(!sp||(!navCase&&prev&&!/[\s\u00a0]/.test(prev))){lastTab.current=now;return;}
      lastTab.current=0;
      const ns=navSnap.current;navSnap.current=null;
      n.deleteData(o-1,1);
      if(navCase&&p.textContent===ns.text){
        // אחרי החלפת הדובר הסמן עומד בתחילת הטקסט של הפסקה, ליד השם (כך ליאת עובדת)
        setSpeakerOn(p,sp);caretToStart(p);recount();dirty();
        setMsg('הדובר של הפסקה הוחלף ל"'+sp.name+'".');return;
      }
      applyCode(sp,p,n,o-1);
      return;
    }
    if(e.key==='Enter'&&p){
      e.preventDefault();
      if(!r.collapsed)r.deleteContents();
      // "סעיף 1: ..." או "החלטה סעיף 1: ..." בסוף פסקה: הופך לכותרת, והדובר עובר לפסקה הבאה
      let headSp=null;
      if(!p.classList.contains('h1')&&!p.classList.contains('h2')&&!textAfter(p,r.startContainer,r.startOffset).trim()){
        const b0=spOf(p);const body=p.textContent.slice(b0?b0.textContent.length:0);
        const h=headingOf(body);
        if(h){
          const was=b0?b0.textContent.replace(/:\s*$/,''):null;
          let n=h.n;
          if(h.lvl===1&&n==null){const all=[...ed.current.querySelectorAll('p')];n=all.slice(0,all.indexOf(p)).filter(x=>x.classList.contains('h1')).length+1;}
          p.textContent=h.lvl===1?n+'. '+h.title:h.title;
          p.classList.remove('tagline');p.classList.add('h'+h.lvl);
          const c=document.createRange();c.setStart(p.firstChild,p.firstChild.length);c.collapse(true);sel.removeAllRanges();sel.addRange(c);
          headSp=(was&&spRef.current.find(x=>x.name===was))||null;
          const r3=sel.getRangeAt(0);const np=splitAt(p,r3.startContainer,r3.startOffset);
          if(headSp){setSpeakerOn(np,headSp);if(!np.querySelector('br'))np.appendChild(document.createElement('br'));}
          recount();caretToStart(np);dirty();return;
        }
      }
      // כמו ב-YB: לא יורדים שורה אם הפסקה לא נגמרת בסימן פיסוק
      if(tr.blockNoPunct){
        const bt=textBefore(p,r.startContainer,r.startOffset);
        if(bt.trim()&&!endsWithMark(bt)){
          if(tr.autoPeriod){
            const n=r.startContainer,o=r.startOffset;
            let k=o;if(n.nodeType===3)while(k>0&&/[\s\u00a0]/.test(n.data[k-1]))k--;
            if(n.nodeType===3){n.insertData(k,'.');const c=document.createRange();c.setStart(n,o+1);c.collapse(true);sel.removeAllRanges();sel.addRange(c);}
          }else{setMsg('אי אפשר לרדת שורה: הפסקה לא נגמרת בסימן פיסוק.');p.classList.add('nopunct');setTimeout(()=>p.classList.remove('nopunct'),900);return;}
        }
      }
      const r2=sel.getRangeAt(0);
      if((e.shiftKey||tr.dialog===false)&&atTextStart(p,r2.startContainer,r2.startOffset))return;
      const np=splitAt(p,r2.startContainer,r2.startOffset);
      // דיאלוג: Enter עובר לדובר שדיבר לפני הנוכחי (ליאת, לודה, ליאת...). Tab פעמיים או Shift+Enter ממשיכים את אותו דובר
      if(!e.shiftKey&&tr.dialog!==false){
        const nameOf=x=>{const b=spOf(x);return b?b.textContent.replace(/:\s*$/,''):null;};
        let q=p,cur=null;while(q&&!(cur=nameOf(q)))q=q.previousElementSibling;
        let other=null;if(q)for(let x=q.previousElementSibling;x;x=x.previousElementSibling){const n=nameOf(x);if(n&&n!==cur){other=n;break;}}
        const sp=other&&spRef.current.find(x=>x.name===other);
        if(sp){setSpeakerOn(np,sp);if(!np.textContent.replace(sp.name+':','').trim()&&!np.querySelector('br'))np.appendChild(document.createElement('br'));recount();}
      }
      caretToStart(np);dirty();setMsg(m=>m.startsWith('אי אפשר לרדת')?'':m);
      return;
    }
    if(e.key==='Backspace'&&p&&r.collapsed&&!textBefore(p,r.startContainer,r.startOffset).replace(/[\s ]/g,'')){
      const prevP=p.previousElementSibling;
      if(!prevP||prevP.nodeName!=='P')return;
      e.preventDefault();
      const b=spOf(p);if(b)b.remove();
      const k=prevP.textContent.replace(/[\s ]+$/,'').length;
      prevP.appendChild(document.createTextNode(' '));
      while(p.firstChild)prevP.appendChild(p.firstChild);
      p.remove();tidyInner(prevP);
      caretAtOffset(prevP,k);
      recount();dirty();
    }
  }
  function onMouseDown(e){
    numbersOnLeave(e,typingOf(settings));
    const p=paraOf(e.target,ed.current);if(!p)return;
    const box=p.getBoundingClientRect();
    // לחיצה על מספר השורה מקפיצה את ההקלטה לתחילת הפסקה
    if(e.clientX>box.right-44){e.preventDefault();seekTo(timeAt(p));if(a()&&a().paused)play();return;}
    // לחיצה על שם הדובר (או בעמודה שלו): הסמן עובר לתחילת הפסקה, כדי להקליד אות ו-Tab
    if(e.target.closest&&e.target.closest('b.sp')||(spOf(p)&&e.clientX>box.right-150)){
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
  function onInput(){if(fr){clearTimeout(window.__frT);window.__frT=setTimeout(()=>refind(),400);}lastType.current=Date.now();armIdleNum();if(insertTimeMark())dirty();else if(ed.current.querySelectorAll('span.tm').length!==tmCount.current)listMarks();followCaret();
    if(!ed.current.querySelector('p')&&ed.current.textContent){const p=document.createElement('p');while(ed.current.firstChild)p.appendChild(ed.current.firstChild);ed.current.appendChild(p);}
    dirty();}

  /* ---------- החלפה אוטומטית: הוספה בלי לצאת מהמסך ---------- */
  const ac=useAutocorrect();
  const [acOpen,setAcOpen]=useState(false);const [exOpen,setExOpen]=useState(false);
  /* ---------- חיפוש והחלפה (Ctrl+H), כמו בוורד ---------- */
  const [fr,setFr]=useState(null); // {q,r,whole,mcase}
  const [frInfo,setFrInfo]=useState({n:0,cur:-1,msg:''});
  const frRanges=useRef([]),frCur=useRef(-1),frFrom=useRef(null),frUndo=useRef(null),frQRef=useRef(null);
  const [frCanUndo,setFrCanUndo]=useState(0);
  function openFind(){
    const sel=getSelection();let q='';
    if(sel.rangeCount&&ed.current.contains(sel.anchorNode)){const r=sel.getRangeAt(0);frFrom.current=r.cloneRange();if(!r.collapsed)q=r.toString().trim().slice(0,80);}
    setFr(f=>({q:q||(f&&f.q)||'',r:(f&&f.r)||'',whole:!!(f&&f.whole),mcase:!!(f&&f.mcase)}));
    frCur.current=-1;
    setTimeout(()=>{if(frQRef.current){frQRef.current.focus();frQRef.current.select();}},0);
  }
  function closeFind(){
    const r=frRanges.current[frCur.current];
    clearPaint();setFr(null);frRanges.current=[];
    ed.current.focus();
    if(r){try{const c=r.cloneRange();c.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(c);}catch(e){}}
  }
  function refind(keep){
    if(!fr||!fr.q){frRanges.current=[];paint([]);setFrInfo(i=>({...i,n:0,cur:-1}));return [];}
    const rs=findAll(ed.current,fr.q,{whole:fr.whole,matchCase:fr.mcase});
    frRanges.current=rs;
    let cur=keep!=null?Math.min(keep,rs.length-1):-1;
    frCur.current=cur;paint(rs,cur);setFrInfo(i=>({...i,n:rs.length,cur}));
    return rs;
  }
  useEffect(()=>{if(fr)refind();// eslint-disable-next-line
  },[fr&&fr.q,fr&&fr.whole,fr&&fr.mcase]);
  function showMatch(i){
    const rs=frRanges.current;if(!rs.length)return;
    frCur.current=i;paint(rs,i);setFrInfo(x=>({...x,cur:i,msg:''}));
    const el=rs[i].startContainer.parentElement;const p=el&&el.closest('p');
    if(p)p.scrollIntoView({block:'center'});
  }
  function frNext(dir){
    let rs=frRanges.current;if(!rs.length)rs=refind();if(!rs.length){setFrInfo(x=>({...x,msg:'לא נמצא'}));return;}
    let i=frCur.current;
    if(i<0){
      // מהמקום שבו עמד הסמן
      const f=frFrom.current;i=dir>0?0:rs.length-1;
      if(f){const k=rs.findIndex(r=>r.compareBoundaryPoints(Range.START_TO_START,f)>=0);i=dir>0?(k<0?0:k):((k<0?rs.length:k)-1+rs.length)%rs.length;}
    }else i=(i+dir+rs.length)%rs.length;
    showMatch(i);
  }
  function frReplace(){
    const rs=frRanges.current;const i=frCur.current;
    if(i<0||!rs[i]){frNext(1);return;}
    replaceRange(rs[i],fr.r);dirty();
    const left=refind(i);
    if(left.length)showMatch(Math.min(i,left.length-1));else setFrInfo(x=>({...x,msg:'אין עוד'}));
  }
  function frReplaceAll(){
    const rs=refind();if(!rs.length){setFrInfo(x=>({...x,msg:'לא נמצא'}));return;}
    frUndo.current=ed.current.innerHTML;
    for(let k=rs.length-1;k>=0;k--)replaceRange(rs[k],fr.r);
    dirty();refind();setFrCanUndo(rs.length);setFrInfo(x=>({...x,msg:`הוחלפו ${rs.length} מקומות`}));
  }
  function frUndoAll(){
    if(frUndo.current==null)return;ed.current.innerHTML=frUndo.current;frUndo.current=null;setFrCanUndo(0);
    recount();dirty();refind();setFrInfo(x=>({...x,msg:'ההחלפה בוטלה'}));
  }
  useEffect(()=>{
    const onKey=e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.code==='KeyH'){e.preventDefault();openFind();}};
    window.addEventListener('keydown',onKey,true);return()=>{window.removeEventListener('keydown',onKey,true);clearPaint();};
  // eslint-disable-next-line
  },[]);
  const [acF,setAcF]=useState('');const [acT,setAcT]=useState('');const [acMsg,setAcMsg]=useState('');
  const acRange=useRef(null),acToRef=useRef(null);
  // Ctrl+4 או F8: הקיצור נלקח מהמילה שלפני הסמן או מהטקסט המסומן, והסמן עובר לשדה "מוחלף ב-"
  function startAcAdd(){
    const sel=getSelection();
    acRange.current=sel.rangeCount?sel.getRangeAt(0).cloneRange():null;
    setAcF(wordAtCaret());setAcT('');setAcMsg('');setAcOpen(true);
    setTimeout(()=>acToRef.current&&acToRef.current.focus(),0);
  }
  function backToText(){
    setAcOpen(false);
    ed.current.focus();
    if(acRange.current){const s=getSelection();s.removeAllRanges();s.addRange(acRange.current);}
  }
  async function addAc(){
    const f=acF.trim(),t=acT.trim();if(!f||!t)return;
    try{
      await upsertAutocorrect([{src:f,dst:t}]);
      setAcF('');setAcT('');backToText();setMsg(`נוסף להחלפה האוטומטית: ${f} ← ${t}`);
    }catch(e){setAcMsg(e.message);}
  }

  /* ---------- דוברים ---------- */
  // שינוי שמות בכל הפסקאות לפי מיפוי {שם ישן: שם חדש}, עם הצבע של הדובר החדש
  // לפני כל שינוי של דוברים בכל התמליל נשמר עותק, כדי שאפשר יהיה לבטל
  const spUndo=useRef(null);const [canUndoSp,setCanUndoSp]=useState('');
  function snapSp(what){spUndo.current={html:ed.current.innerHTML,speakers:spRef.current.map(x=>({...x}))};setCanUndoSp(what);}
  function undoSp(){
    const u=spUndo.current;if(!u)return;
    ed.current.innerHTML=u.html;spRef.current=u.speakers;setSpeakers(u.speakers);
    spUndo.current=null;setCanUndoSp('');recount();dirty();setMsg('הפעולה על הדוברים בוטלה.');
  }
  function relabel(map,list,what){
    snapSp(what||'שינוי דוברים');
    const byName=Object.fromEntries(list.map(s=>[s.name,s]));
    ed.current.querySelectorAll('b.sp').forEach(b=>{
      const n=b.textContent.replace(/:\s*$/,'');
      if(n in map){const t=map[n];b.textContent=t+':';b.style.color=(byName[t]&&byName[t].color)||'';}
    });
    setSpeakers(list);recount();dirty();
  }
  // שינוי שם: נשמר ביציאה מהשדה או ב-Enter. שם של דובר אחר שקיים = איחוד
  function renameSpeaker(i,name){
    name=name.trim();const old=speakers[i].name;
    if(!name||name===old)return;
    // ישיבה: שם מרשימת המשתתפים של הלקוח מביא איתו את השם המלא והתפקיד
    const ros=kind==='meeting'&&roster.find(c=>c.full&&(c.name.trim()===name||c.full.trim()===name));
    if(ros&&!speakers.some((s,k)=>k!==i&&(s.name===shortOf(ros.full)))){setFull(i,ros.full);return;}
    const j=speakers.findIndex((s,k)=>k!==i&&s.name===name);
    if(j>=0){
      if(!confirm(`"${name}" כבר קיים. לאחד את כל הפסקאות של "${old}" לתוך "${name}"?\n\nאחרי איחוד יישאר רק "${name}". אם רצית להחליף ביניהם, בטלי כאן ובחרי ב-⋯ "החלפה עם ${name}".`)){setSpeakers(sp=>[...sp]);return;}
      mergeSpeaker(i,j);return;
    }
    relabel({[old]:name},speakers.map((s,k)=>k===i?{...s,name}:s));
  }
  const [swA,setSwA]=useState('');const [swB,setSwB]=useState('');
  // דובר שכל הפרטים שלו מולאו מוצג בשורה אחת (שם בלבד). לחיצה על השם פותחת את הפרטים
  const [spOpenSet,setSpOpenSet]=useState(()=>new Set());
  const spDone=s=>!!s.gender&&(kind!=='meeting'||!!(s.full||'').trim());
  const spOpen=s=>!spDone(s)||spOpenSet.has(s.name);
  const toggleSp=(n,on)=>setSpOpenSet(x=>{const y=new Set(x);if(on)y.add(n);else y.delete(n);return y;});
  function swapSpeaker(i,j){
    const a=speakers[i],b=speakers[j];
    relabel({[a.name]:b.name,[b.name]:a.name},speakers,`החלפה בין ${a.name} ל${b.name}`);
    setMsg(`הוחלפו: כל מה שהיה "${a.name}" הוא עכשיו "${b.name}", ולהפך.`);
  }
  function mergeSpeaker(i,j){
    const a=speakers[i],b=speakers[j];
    relabel({[a.name]:b.name},speakers.filter((s,k)=>k!==i),`איחוד ${a.name} לתוך ${b.name}`);
    setMsg(`כל הפסקאות של "${a.name}" עברו ל"${b.name}".`);
  }
  function removeSpeaker(i){relabel({},speakers.filter((s,k)=>k!==i));}
  // שינוי האות של דובר. אם האות תפוסה, שני הדוברים מתחלפים באותיות
  function changeCode(i){
    const v=(prompt(`איזו אות להקליד בשביל "${speakers[i].name}"? (אות אחת, ואחריה Tab)`,speakers[i].code)||'').trim();
    if(!v)return;if(v.length!==1){setMsg('הקוד צריך להיות אות אחת.');return;}
    const j=speakers.findIndex((x,k)=>k!==i&&x.code===v);
    setSpeakers(sp=>sp.map((x,k)=>k===i?{...x,code:v}:k===j?{...x,code:speakers[i].code}:x));dirty();
    setMsg(j>=0?`האות ${v} הייתה של "${speakers[j].name}", ועכשיו שלו ${speakers[i].code}.`:`"${speakers[i].name}": מקלידים ${v} ואז Tab.`);
  }
  // הדובר הזה לכל הפסקאות שמסומנות בתמליל (גם אם הסימון מתחיל או נגמר באמצע פסקה)
  const selRange=useRef(null);
  function assignSelected(i){
    const r=selRange.current;const sp=speakers[i];
    if(!r||!ed.current.contains(r.commonAncestorContainer)){setMsg('קודם מסמנים בתמליל את הפסקאות (גוררים עם העכבר), ואז בוחרים כאן.');return;}
    const ps=[...ed.current.querySelectorAll('p')].filter(p=>r.intersectsNode(p)&&!p.classList.contains('h1')&&!p.classList.contains('h2')&&!p.classList.contains('tagline'));
    if(!ps.length)return;
    snapSp(`${ps.length} פסקאות ל${sp.name}`);
    ps.forEach(p=>setSpeakerOn(p,sp));
    recount();dirty();setMsg(`${ps.length} פסקאות עברו ל"${sp.name}".`);
  }
  function spAction(i,v){
    if(!v)return;const [kind,j]=v.split(':');
    if(kind==='sel'){assignSelected(i);return;}
    if(kind==='swap')swapSpeaker(i,+j);
    else if(kind==='merge')mergeSpeaker(i,+j);
    else if(kind==='del')removeSpeaker(i);
    else if(kind==='code')changeCode(i);
  }
  // ישיבה: שם מלא ותפקיד לרשימת המשתתפים, ובתמליל הקיצור (עו"ד י. כהן)
  function setFull(i,v){
    v=v.trim();const s0=speakers[i];if((s0.full||'')===v)return;
    const short=shortOf(v);
    const clash=short&&speakers.some((x,k)=>k!==i&&x.name===short);
    const list=speakers.map((x,k)=>k===i?{...x,full:v,name:short&&!clash?short:x.name}:x);
    if(short&&!clash&&short!==s0.name)relabel({[s0.name]:short},list);else{setSpeakers(list);dirty();}
    if(clash)setMsg(`"${short}" כבר קיים בין הדוברים, אז השם בתמליל לא שונה.`);
  }
  const kind=kindOf(settings,work);
  // רשימת המשתתפים של הלקוח: מהעבודה ומהתיקייה (שם מלא ותפקיד בישיבה)
  const roster=useMemo(()=>{const out=[],seen=new Set();
    [...((work.meta&&work.meta.client)||[]),...((folderOf(settings,work)||{}).client||[])].forEach(c=>{const n=(c.name||'').trim();if(n&&!seen.has(n)){seen.add(n);out.push(c);}});
    return out;},[work.meta,settings.folders]);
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
  function addSpeaker(){
    const i=speakers.length;
    setSpeakers(sp=>[...sp,{name:'דובר '+(i+1),gender:'',code:CODES.find(c=>!sp.some(x=>x.code===c))||'',color:colorOf(i)}]);dirty();
  }
  // לחיצה על קוד בלוח: הפסקה שבה נמצא הסמן עוברת לדובר הזה
  function codeClick(sp){
    const sel=getSelection();
    const p=sel.rangeCount?paraOf(sel.getRangeAt(0).startContainer,ed.current):null;
    if(!p){setMsg('קודם מקמי את הסמן בפסקה.');return;}
    setSpeakerOn(p,sp);recount();dirty();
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

  /* ---------- סימונים ---------- */
  const marks=()=>ed.current?[...ed.current.querySelectorAll(MARK_SEL)]:[];
  const rulesById=useRef(new Map());
  useEffect(()=>{rulesById.current=new Map(rules.map(r=>[r.id,r]));},[rules]);
  function updateNav(i){
    const ms=marks();
    ed.current.querySelectorAll('mark.cur').forEach(m=>m.classList.remove('cur'));
    if(ms[i])ms[i].classList.add('cur');
    let info=null;const m=ms[i];
    if(m&&m.dataset.id){const r=rulesById.current.get(m.dataset.id);if(r){const c=m.dataset.ctx;info={auto:m.classList.contains('lrn-a'),r,ctx:c||'',cs:c&&r.contexts?r.contexts[c]:null};}}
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

  /* ---------- ייצוא ישר ממסך העבודה ---------- */
  const [tpls,setTpls]=useState([]);
  useEffect(()=>{listTemplates().then(setTpls).catch(()=>setTpls([]));},[]);
  const [tplOwn,setTplOwn]=useState(()=>(work.meta&&work.meta.template)||'');
  const tplInherited=templateIdFor(settings,{...work,meta:{...(work.meta||{}),template:undefined}});
  function chooseTpl(v){setTplOwn(v);onSave({meta:{...(work.meta||{}),template:v||undefined}}).catch(()=>{});}
  const m0=work.meta||{};
  // שם קובץ הקול ואורך ההקלטה: מההקלטה הפתוחה, אחרת ממה שנשמר
  const exInfo={fName:(m0.fNameEdited&&m0.fName)||baseName(file?file.name:m0.audioName)||m0.fName||work.name,
    fLen:dur?fmtTime(dur,true):(m0.fLen||(m0.duration?fmtTime(m0.duration,true):'')),fDate:m0.fDate||'',
    order:orderOf(settings,work,m0.fOrder||''),workName:work.name,vars:varsFor(settings,work),fullNames:fullNamesFor(settings,work,speakers)};
  const tplFields=useTemplateFields(settings,tplOwn||tplInherited);
  const wFolder=folderOf(settings,work);
  async function doExport(){
    flush();
    const warn=await exportWord({settings,paras:readParas(ed.current),templateId:tplOwn||tplInherited,info:exInfo});
    setMsg(warn||'הקובץ ירד.');
    // ייצוא = העבודה גמורה, אז המערכת לומדת מהתיקונים כבר עכשיו
    finish(true);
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
      const lastLearn={at:new Date().toISOString(),msg:res.msg};
      await onSave({html:cleanHtml(ed.current.innerHTML),speakers,learned_from:res.learnedFrom,meta:{...(workR.current.meta||{}),lastLearn},...(fromExport?{}:{status:'done'})});
      if(fromExport){if(!res.none)await refreshRules();setMsg(m=>m+' '+res.msg);setBusy(false);return;}
      setSaved('נשמר בענן '+new Date().toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'}));
      if(!res.none)await refreshRules();
      setMsg(res.msg);
    }catch(e){setMsg('הלמידה לא נשמרה: '+e.message);}
    setBusy(false);
  }

  const pct=dur?Math.min(100,cur/dur*100):0;
  return (
    <div className="ws">
      <div className="player">
        <div className="pl-title"><input className="title-in" key={work.name} defaultValue={work.name} title="לחיצה לשינוי שם העבודה"
          onBlur={e=>{const v=e.target.value.trim();if(v&&v!==work.name)onSave({name:v}).catch(()=>{});else e.target.value=work.name;}}
          onKeyDown={e=>{if(e.key==='Enter')e.target.blur();if(e.key==='Escape'){e.target.value=work.name;e.target.blur();}}}/></div>
        <div className="pl-meta">
          {file?<>{file.name} · {mb(file.size)}</>:'אין הקלטה פתוחה'}
          {' · '}{pedal.connected?<span className="ok">פדל מחובר</span>:pedalSupported()?
            <button className="lnk" onClick={()=>connectPedal().catch(e=>setErr(e.message))}>חיבור פדל</button>:<span>הפדל עובד רק בכרום או Edge</span>}
          {' · '}<span className={saved.startsWith('נשמר')?'ok':saved.startsWith('השמירה')?'err':''} title="כל שינוי נשמר לבד במסד, שתי שניות אחרי שמפסיקים להקליד">{saved}</span>
        </div>
        {!src?<div className="pl-open">
            {handle&&<button className="pbtn wide" onClick={reopen}>לפתוח שוב את "{handle.name}"</button>}
            <button className="pbtn wide" onClick={openAudio}>{handle?'הקלטה אחרת':'פתיחת הקלטה'}</button>
            <input id="wsAudioIn" type="file" accept="audio/*,video/*" hidden onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)loadFile(f);}}/>
          </div>
          :<><div className="pl-clock" dir="ltr" title="איפה את בהקלטה"><b>{fmtTime(cur,dur>=3600)}</b><span> / {fmtTime(dur,dur>=3600)}</span>{dur?<small>{Math.round(pct)}%</small>:null}</div>
          <div className="pl-btns" dir="ltr">
            {[15,10,5].map(s=><button key={'b'+s} className="pbtn" onClick={()=>jump(-s)} title={'אחורה '+s+' שניות'}>⏪<small>{s}s</small></button>)}
            <button className="pbtn play" onClick={toggle} title="הפעלה ועצירה">{playing?'❚❚':'▶'}</button>
            {[5,10,15].map(s=><button key={'f'+s} className="pbtn" onClick={()=>jump(s)} title={'קדימה '+s+' שניות'}>⏩<small>{s}s</small></button>)}
            <select className="rate" value={String(P.rate||1)} onChange={e=>setSettings({player:{...(settings.player||{}),rate:+e.target.value}})} title="מהירות">
              {[0.5,0.6,0.7,0.8,0.9,1,1.1,1.2,1.3,1.5,1.75,2].map(v=><option key={v} value={String(v)}>×{v}</option>)}
            </select>
          </div></>}
        {src&&<input className="seek" type="range" min={0} max={dur||0} step={0.1} value={cur} dir="ltr"
          onChange={e=>seekTo(+e.target.value)} style={{'--p':pct+'%'}}/>}
        <audio ref={au} src={src||undefined} preload="auto" onTimeUpdate={onTime} onPlay={()=>setPlaying(true)} onPause={()=>{setPlaying(false);setTimeout(()=>savePos(true),50);}}
          onLoadedMetadata={e=>{if(isFinite(e.target.duration)){setDur(e.target.duration);audioMeta(e.target.duration);}e.target.playbackRate=+P.rate||1;timesCache.current=null;
            if(!audioRestored.current){audioRestored.current=true;const lp=lastPosOf();if(lp&&lp.t&&lp.t<(e.target.duration||1e9))e.target.currentTime=lp.t;}}}
          onError={()=>src&&setErr('הדפדפן לא מצליח לנגן את הקובץ הזה. אם זה WMA, צריך להמיר אותו ל-MP3 או M4A.')}/>
        {err&&<div className="pl-err">{err}</div>}
      </div>

      <div className="ws-body" style={{'--sidew':sideW+'px'}}>
        <div className="side-resize" style={{left:sideW-4}} onPointerDown={dragSide} title="גררי כדי להרחיב או לצמצם את הפאנל"/>
        <div className="ws-pagewrap">
          {fr&&<div className="findbar" role="search" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();closeFind();}}}>
            <div className="fb-row">
              <input ref={frQRef} placeholder="חיפוש" value={fr.q} onChange={e=>{frCur.current=-1;setFr({...fr,q:e.target.value});}}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();frNext(e.shiftKey?-1:1);}}}/>
              <span className="fb-count">{fr.q?(frInfo.n?(frInfo.cur>=0?`${frInfo.cur+1} מתוך ${frInfo.n}`:`${frInfo.n} נמצאו`):'0'):''}</span>
              <button className="btn btn-ghost btn-sm" onClick={()=>frNext(-1)} title="הקודם (Shift+Enter)">‹</button>
              <button className="btn btn-ghost btn-sm" onClick={()=>frNext(1)} title="הבא (Enter)">›</button>
              <button className="fb-x" onClick={closeFind} title="סגירה (Esc)">✕</button>
            </div>
            <div className="fb-row">
              <input placeholder="החלפה ב-" value={fr.r} onChange={e=>setFr({...fr,r:e.target.value})}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(e.ctrlKey)frReplaceAll();else frReplace();}}}/>
              <button className="btn btn-primary btn-sm" onClick={frReplace} title="Enter">החלפה</button>
              <button className="btn btn-primary btn-sm" onClick={frReplaceAll} title="Ctrl+Enter">החלפת הכל</button>
            </div>
            <div className="fb-row fb-opts">
              <label><input type="checkbox" checked={fr.whole} onChange={e=>{frCur.current=-1;setFr({...fr,whole:e.target.checked});}}/> מילה שלמה</label>
              <label><input type="checkbox" checked={fr.mcase} onChange={e=>{frCur.current=-1;setFr({...fr,mcase:e.target.checked});}}/> אותיות גדולות/קטנות (אנגלית)</label>
              {frInfo.msg&&<span className="fb-msg">{frInfo.msg}</span>}
              {frCanUndo>0&&<button className="lnk" onClick={frUndoAll}>ביטול ההחלפה</button>}
            </div>
          </div>}
          {draft&&<div className="draft-note" role="alert">
            נמצא במחשב הזה נוסח של העבודה שלא הגיע לענן (מ-{new Date(draft.at).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}).
            <button className="btn btn-run btn-sm" onClick={restoreDraft}>לשחזר אותו</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>{delDraft(draftKey);setDraft(null);}}>להשאיר את מה שבענן</button></div>}
          <div className={'ws-page'+(focusPct()?' has-line':'')} ref={pageRef}>
            <div ref={ed} id="editor" contentEditable suppressContentEditableWarning spellCheck={false}
              onKeyDown={onKeyDown} onKeyUp={e=>{if(/^(Enter|Tab|Backspace|Arrow(Up|Down)|Page(Up|Down))$/.test(e.key)||(e.ctrlKey&&/^(Home|End)$/.test(e.key)))followCaret();}}
              onInput={onInput} onMouseDown={onMouseDown} onClick={onClick}/>
          </div>
          {(focusPct()>0||lineDrag!=null)&&<div className={'focusline'+(lineDrag!=null?' drag':'')} style={{top:(lineDrag??focusPct())+'%'}}>
            <span className="fl-handle" onPointerDown={dragLine} title="קו הכתיבה: גררי למעלה או למטה">▸</span></div>}
          {styleNote&&<div className="style-note" role="status">
            למדתי: מספר אחרי "{styleNote.word}" נכתב בספרות{styleNote.n?`, ועדכנתי ${styleNote.n} פסקאות בתמליל`:''}.
            <button className="lnk" onClick={undoStyle}>ביטול</button>
            <button className="lnk" onClick={()=>setStyleNote(null)} title="סגירה">✕</button></div>}
        </div>

        <aside className="ws-side">
          <div className="side-card">
            <h3>דוברים</h3>
            {speakers.length>=2&&<div className="sp-swap">
              <div className="sp-swap-t">⇄ החלפת דוברים בכל התמליל</div>
              <select value={swA} onChange={e=>setSwA(e.target.value)}><option value="">בחרי דובר</option>{speakers.map((o,j)=><option key={j} value={j}>{o.name}</option>)}</select>
              <span>עם</span>
              <select value={swB} onChange={e=>setSwB(e.target.value)}><option value="">בחרי דובר</option>{speakers.map((o,j)=><option key={j} value={j}>{o.name}</option>)}</select>
              <button className="btn btn-primary btn-sm" disabled={swA===''||swB===''||swA===swB} onClick={()=>{swapSpeaker(+swA,+swB);setSwA('');setSwB('');}}>החלפה</button>
              <div className="sp-swap-h">כל מה שהמערכת שייכה לראשון יעבור לשני, ולהפך. אפשר לבטל.</div>
            </div>}
            <div className="kindrow"><span>סוג התמלול:</span>
              <select value={kind} onChange={e=>setKind(e.target.value)}><option value="conv">שיחה רגילה</option><option value="meeting">ישיבה</option></select></div>
            {kind==='meeting'&&<p className="tip" style={{margin:'0 0 6px'}}>בישיבה: לכל דובר כותבים שם מלא ותפקיד. ברשימת המשתתפים יופיע המלא, ובתמליל הקיצור (עו"ד י. כהן).</p>}
            <table className="sptable"><thead><tr><th>קוד</th><th>שם</th><th></th></tr></thead><tbody>
              {speakers.map((s,i)=>([
                <tr key={i}>
                  <td><button className="code" style={{color:s.color}} onClick={()=>codeClick(s)} title={'הקלדת '+s.code+' ואז Tab, או לחיצה כאן'}>{s.code}</button></td>
                  <td>{!spOpen(s)?<button className="sp-nm" style={{color:s.color}} title={(s.full?s.full+'. ':'')+'לחיצה לפתיחת הפרטים'} onClick={()=>toggleSp(s.name,true)}>{s.name}</button>:<>
                    <input type="text" key={s.name} defaultValue={s.name} style={{color:s.color}} list="clientNames" title="שינוי השם משנה אותו בכל הפסקאות"
                      onBlur={e=>renameSpeaker(i,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}if(e.key==='Escape'){e.target.value=s.name;e.target.blur();}}}/>
                    <select value={s.gender||''} onChange={e=>setGender(i,e.target.value)}><option value="">זכר/נקבה?</option><option value="m">זכר</option><option value="f">נקבה</option></select>
                    {spDone(s)&&<button className="lnk sp-close" onClick={()=>toggleSp(s.name,false)}>סגירה ▴</button>}</>}</td>
                  <td className="cnt">({counts[s.name]||0})
                    <select className="spact" value="" onChange={e=>spAction(i,e.target.value)} title="החלפה או איחוד עם דובר אחר">
                      <option value="">⋯</option>
                      <option value="code">שינוי האות ({s.code||'אין'})</option>
                      <option value="sel">{s.name} לפסקאות המסומנות בתמליל</option>
                      {speakers.map((o,j)=>j!==i&&<option key={'s'+j} value={'swap:'+j}>החלפה עם {o.name}</option>)}
                      {speakers.map((o,j)=>j!==i&&<option key={'m'+j} value={'merge:'+j}>איחוד לתוך {o.name}</option>)}
                      {!counts[s.name]&&<option value="del">מחיקת הדובר</option>}
                    </select></td>
                </tr>,
                kind==='meeting'&&spOpen(s)&&<tr key={'f'+i} className="fullrow"><td/><td colSpan={2}>
                  <input type="text" key={'full'+s.name+(s.full||'')} defaultValue={s.full||''} placeholder={'שם מלא ותפקיד, למשל עו"ד יוסי כהן, יו"ר'}
                    onBlur={e=>setFull(i,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}}}/></td></tr>]))}
            </tbody></table>
            {canUndoSp&&<div className="sp-undo"><button className="btn btn-primary btn-sm" onClick={undoSp}>↶ ביטול: {canUndoSp}</button></div>}
            <button className="btn btn-ghost btn-sm" onClick={addSpeaker}>+ דובר</button>{' '}
            <button className="btn btn-ghost btn-sm" onClick={()=>checkGender(speakers)} title="מסמן מקומות כמו &quot;אני יודע&quot; אצל דוברת">בדיקת זכר/נקבה</button>
            <datalist id="clientNames">{roster.map(c=><option key={c.name} value={c.name}>{c.full||''}</option>)}</datalist>
            <p className="tip">דובר שמילאת את הפרטים שלו מוצג בשורה אחת. לחיצה על השם פותחת את הפרטים, ושינוי השם משנה אותו בכל התמליל. ב-⋯ אפשר להחליף בין שני דוברים, לאחד דובר לתוך אחר, או לתת דובר לכל הפסקאות שסימנת בעכבר. להחלפת דובר בפסקה אחת: מקלידים את הקוד ואז Tab. בתחילת פסקה זה מחליף את הדובר שלה, ובאמצע פסקה זה פותח פסקה חדשה לדובר הזה.</p>
          </div>

          {tms.length>0&&<div className="side-card">
            <h3>נקודות זמן {tms.length?'('+tms.length+')':''}</h3>
            {!tms.length?<p className="tip" style={{marginTop:0}}>מקלידים [[ בתמליל, ונכנסת נקודת זמן מהמקום שבו ההקלטה עומדת. טוב למקומות לא ברורים שרוצים לחזור אליהם.</p>:
            <div className="tmlist">{tms.map((m,i)=>(
              <div key={i} className="tmrow"><button className="tmgo" onClick={()=>goMark(m)} title="מעבר למקום ולזמן בהקלטה">
                <b>{fmtTime(m.t,true)}</b><span>שורה {m.line}{m.before?': …'+m.before:''}</span></button>
                <button className="tmdel" onClick={()=>delMark(m)} title="מחיקת נקודת הזמן">×</button></div>))}</div>}
          </div>}

          <div className="side-card">
            <h3>לבדיקה</h3>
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
              {nav.info&&nav.info.kw&&<span>מילה רגישה, כדאי לשמוע שוב</span>}
              {nav.info&&nav.info.gen&&<span>{nav.info.gen==='f'?'דוברת':'דובר'}, אבל כתוב "{nav.info.word}". אולי <b>{nav.info.fix}</b>?</span>}
              <div className="row" style={{marginTop:4}}>
                {nav.info&&nav.info.r&&(nav.info.auto
                  ?<button className="btn btn-danger btn-sm" onClick={()=>resolveMark(nav.info.r.wrong)}>להחזיר</button>
                  :<button className="btn btn-primary btn-sm" onClick={()=>resolveMark(nav.info.r.right)}>להחליף</button>)}
                {nav.info&&nav.info.gen&&<button className="btn btn-primary btn-sm" onClick={()=>resolveMark(nav.info.fix)}>להחליף</button>}
                <button className="btn btn-ok btn-sm" onClick={()=>resolveMark()}>✓ תקין</button>
              </div>
              {nav.info&&nav.info.r&&!nav.info.auto&&nav.info.same>1&&<button className="btn btn-ghost btn-sm" style={{marginTop:4}} onClick={()=>ruleOff(nav.info.r)}>
                "{nav.info.r.wrong}" תמיד תקין, לא לסמן יותר</button>}
            </div>}
          </div>

          <div className="side-card">
            <h3>תגיות</h3>
            <div className="tags">
              {allTags.map((t,i)=><button key={i} className={'tag'+(i<tags.block.length?' blk':'')} onMouseDown={e=>e.preventDefault()} onClick={()=>tagClick(t)}
                title={i<9?'Alt+'+(i+1):''}>{i<9&&<small>{i+1}</small>}{t}</button>)}
            </div>
            <p className="tip">לחיצה מכניסה את התגית בסוגריים במקום הסמן. Alt ומספר עושים את אותו דבר מהמקלדת. את הרשימה עורכים בהגדרות.</p>
          </div>

          <div className="side-card">
            <button className="btn btn-primary" style={{width:'100%',marginBottom:6}} onClick={()=>{flush();setExOpen(true);}}>ייצוא ל-Word…</button>
            <button className="btn btn-run" onClick={()=>finish(false)} disabled={busy}>{busy?'לומדת...':'סיום ולמידה'}</button>
            {m0.lastLearn&&<p className="tip" style={{marginTop:4}}>למידה אחרונה: {new Date(m0.lastLearn.at).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}. {m0.lastLearn.msg}</p>}
            {msg&&<div className="learnmsg">{msg}</div>}
            <div className="row"><button className="btn btn-ghost btn-sm" onClick={()=>{flush();goReview();}}>לסקירה ולייצוא ←</button></div>
            <p className="tip">שמירה אוטומטית תוך שתי שניות. לחיצה על מספר שורה, או Ctrl ולחיצה על מילה, מקפיצה את ההקלטה לשם.</p>
          </div>
        </aside>
      </div>
        {acOpen&&<div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)backToText();}}>
          <div className="ws-modal small"><h3>הוספה להחלפה האוטומטית</h3>
            <input className="search" style={{width:'100%',marginBottom:6}} placeholder="מקלידים, למשל ע'ד" value={acF} onChange={e=>setAcF(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();acToRef.current.focus();}if(e.key==='Escape')backToText();}}/>
            <input ref={acToRef} className="search" style={{width:'100%'}} placeholder="מוחלף ב-, למשל עורך דין" value={acT} onChange={e=>setAcT(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addAc();}if(e.key==='Escape')backToText();}}/>
            <div className="row" style={{marginTop:6}}><button className="btn btn-primary btn-sm" onClick={addAc}>הוספה</button>
              {acF&&acT&&ac.map.has(acF.trim())&&<span className="ex">קיים: {ac.map.get(acF.trim())}. יעודכן.</span>}</div>
            {acMsg&&<p className="tip" style={{color:'var(--green)'}}>{acMsg}</p>}
            {ac.err&&<p className="err">{ac.err}</p>}
            <p className="tip">Enter שומר וחוזר לתמליל, Esc סוגר. את הרשימה המלאה עורכים בהגדרות.</p>
                    </div></div>}
        {exOpen&&<div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)setExOpen(false);}}>
          <div className="ws-modal"><button className="ws-modal-x" onClick={()=>setExOpen(false)} title="סגירה">✕</button><h3>ייצוא ל-Word</h3>
            <select className="search" style={{width:'100%',minWidth:0}} value={tplOwn} onChange={e=>chooseTpl(e.target.value)}>
              <option value="">{'דף: '+((tpls.find(t=>t.id===tplInherited)||{}).name||(!tplInherited||tplInherited==='plain'?'עיצוב פשוט':'ברירת המחדל'))}</option>
              {tpls.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}<option value="plain">עיצוב פשוט, בלי דף</option></select>
            <div className="exinfo">
              <div><span>שם הקובץ</span><b>{exInfo.fName||'—'}</b></div>
              <div><span>אורך</span><b>{exInfo.fLen||'—'}</b></div>
              <div><span>מספר הזמנה</span><b>{exInfo.order||'—'}</b></div>
            </div>
            {tplFields.length>0&&<FieldsForm compact fields={tplFields} own={m0.vars} inherited={(wFolder&&wFolder.vars)||{}} from={wFolder?'התיקייה':''} dateDefault={m0.fDate||''}
              onCommit={v=>onSave({meta:{...(work.meta||{}),vars:v}}).catch(()=>{})}/>}
            <button className="btn btn-primary" style={{width:'100%'}} onClick={doExport}>הורדת קובץ Word</button>
            {!file&&!m0.fLen&&<p className="tip">כדי שהאורך יתמלא לבד, צריך לפתוח את ההקלטה פעם אחת במסך הזה.</p>}
            <p className="tip">לשינוי השם או התאריך: במסך הסקירה.</p>
                    </div></div>}
    </div>
  );
}
