'use client';
// כמה גרסאות של אותה הקלטה: ההקלטה הראשית ועוד גיבויים (work.meta.backups).
// כל המסך ממשיך לעבוד עם ציר הזמן של ההקלטה הראשית: כשמנגנים גיבוי, currentTime של האלמנט
// מחזיר "זמן ראשי" (זמן בגיבוי פחות ההיסט), ולכן חותמות זמן, פדל, קפיצות ובדיקה סופית לא משתנים.
// בכל רגע נטען קובץ אחד בלבד (גם בהקלטה של 6.5 שעות), ומעבר ביניהן שומר מקום ומצב ניגון.
import {useEffect,useRef,useState} from 'react';
import {canPick,pickAudioMany,reopenHandle,loadHandle,saveHandle,audioDuration} from '../../lib/audio.js';

export const MAX_BACKUPS=4;
const keyOf=(wid,id)=>wid+':'+id;
const newId=()=>'b'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const R1=n=>Math.round(n*10)/10;

// מחליף את currentTime ו-duration של האלמנט כך שיעבדו בציר הזמן הראשי
export function install(x){
  if(!x||x.__fxTrk)return;
  const P=HTMLMediaElement.prototype,ct=Object.getOwnPropertyDescriptor(P,'currentTime'),du=Object.getOwnPropertyDescriptor(P,'duration');
  x.__fxTrk=true;x.__fxOff=0;x.__fxActive=false;
  // x.__fxSegs: כשיש כמה קבצים עוקבים (useParts), ציר הזמן הוא רצף אחד: זמן וירטואלי = תחילת הקובץ הנוכחי + זמן בתוכו
  Object.defineProperty(x,'currentTime',{configurable:true,
    get(){
      const s=this.__fxSegs;
      if(s&&s.length>1){const st=s[this.__fxSeg||0].start;return st+(this.__fxPend!=null?this.__fxPend:ct.get.call(this)-(this.__fxOff||0));}
      return ct.get.call(this)-(this.__fxOff||0);},
    set(v){
      v=+v||0;const s=this.__fxSegs;
      if(s&&s.length>1&&this.__fxGoSeg){
        let i=0;for(let k=0;k<s.length;k++)if(v>=s[k].start)i=k;
        if(i!==(this.__fxSeg||0)){this.__fxGoSeg(i,v-s[i].start);return;}
        v-=s[i].start;
      }
      if(this.__fxPend!=null){this.__fxPend=v;return;}
      ct.set.call(this,v+(this.__fxOff||0));}});
  Object.defineProperty(x,'duration',{configurable:true,
    get(){
      const s=this.__fxSegs;
      if(s&&s.length>1){const l=s[s.length-1];return l.start+l.dur;}
      return this.__fxActive&&this.__fxMainDur?this.__fxMainDur:du.get.call(this);}});
  x.__fxNative=()=>ct.get.call(x);
  x.__fxSetNative=v=>ct.set.call(x,v);
  x.__fxRawDur=()=>du.get.call(x);
}

export default function useTracks({au,work,onSave,isVid,setErr}){
  const backups0=(work.meta&&work.meta.backups)||[];
  const [files,setFiles]=useState({});      // id -> {url,file,handle,dur}
  const [activeId,setActive]=useState('main');
  const anchor=useRef(0);                      // הזמן הראשי ברגע המעבר האחרון: נקודת הייחוס של הכיול
  const filesRef=useRef(files);filesRef.current=files;
  const metaRef=useRef(work.meta);metaRef.current=work.meta;

  const list=backups0.map((b,i)=>({...b,label:b.label||('גיבוי '+(i+1)),...(files[b.id]||{}),loaded:!!(files[b.id]&&files[b.id].url)}));
  const active=activeId==='main'?null:list.find(b=>b.id===activeId)||null;
  const activeUrl=active&&active.loaded?active.url:null;

  useEffect(()=>{install(au.current);});   // האלמנט מוחלף בין audio ל-video, לכן בודקים בכל רינדור

  const saveMeta=backups=>onSave({meta:{...(metaRef.current||{}),backups}}).catch(()=>{});

  const setFile=async(id,file,handle)=>{
    const url=URL.createObjectURL(file);
    setFiles(f=>{if(f[id]&&f[id].url)URL.revokeObjectURL(f[id].url);return {...f,[id]:{url,file,handle,dur:null}};});
    audioDuration(file).then(d=>setFiles(f=>f[id]?{...f,[id]:{...f[id],dur:d}}:f));
  };

  // טעינה אוטומטית של גיבויים שכבר אושרו בדפדפן הזה
  useEffect(()=>{
    let dead=false;
    (async()=>{
      for(const b of backups0){
        try{
          const h=await loadHandle(keyOf(work.id,b.id));if(!h||dead)continue;
          setFiles(f=>f[b.id]?f:{...f,[b.id]:{handle:h}});
          if(await h.queryPermission({mode:'read'})==='granted'&&!dead)await setFile(b.id,await h.getFile(),h);
        }catch(e){}
      }
    })();
    return ()=>{dead=true;};
    // eslint-disable-next-line
  },[work.id]);
  useEffect(()=>()=>{Object.values(filesRef.current).forEach(f=>f.url&&URL.revokeObjectURL(f.url));},[]);

  const apply=(id,offset)=>{ // מעבר: שומר מקום ומצב ניגון, ואחרי טעינת הקובץ מחזיר אליהם
    const x=au.current;if(!x)return;install(x);
    const t=x.currentTime,was=!x.paused;
    anchor.current=t;
    if(id==='main'){x.__fxActive=false;}
    else{if(!x.__fxActive)x.__fxMainDur=x.__fxRawDur();x.__fxActive=true;}
    x.__fxOff=id==='main'?0:(offset||0);
    const go=()=>{x.removeEventListener('loadedmetadata',go);x.currentTime=Math.max(0,t);if(was)x.play().catch(()=>{});};
    x.addEventListener('loadedmetadata',go);
    setActive(id);
  };
  const offsetOf=id=>{const b=list.find(z=>z.id===id);return b?+b.offset||0:0;};
  const switchTo=id=>{
    if(id===activeId)return;
    if(id!=='main'&&au.current&&(au.current.__fxSeg||0)>0){setErr&&setErr('אי אפשר לעבור לגיבוי כשעומדים בקובץ השני או אחריו. הגיבויים הם של הקובץ הראשון.');return;}
    if(id!=='main'){const b=list.find(z=>z.id===id);if(!b||!b.loaded){setErr&&setErr('הקובץ הזה עוד לא נפתח במחשב הזה. לוחצים עליו ובוחרים את הקובץ.');return;}}
    apply(id,offsetOf(id));
  };
  const cycle=dir=>{
    const ids=['main',...list.filter(b=>b.loaded).map(b=>b.id)];if(ids.length<2)return;
    const i=ids.indexOf(activeId);switchTo(ids[(i+(dir||1)+ids.length)%ids.length]);
  };

  const setOffset=(id,off)=>{
    const o=R1(off),x=au.current,wasActive=id===activeId;
    saveMeta(backups0.map(b=>b.id===id?{...b,offset:o}:b));
    if(x&&wasActive){const t=x.currentTime;x.__fxOff=o;x.currentTime=Math.max(0,t);} // הזמן הראשי נשאר, והקול זז
  };
  const nudge=d=>{if(active)setOffset(active.id,(+active.offset||0)+d);};
  // כיול: הנקודה שבה עומדים עכשיו בגיבוי היא אותה נקודה שהיתה בראשית ברגע המעבר
  const calibrate=()=>{
    const x=au.current;if(!x||!active)return;
    setOffset(active.id,x.__fxNative()-anchor.current);
  };

  const add=async fileSets=>{ // [{file,handle}]
    const room=MAX_BACKUPS-backups0.length;const take=fileSets.slice(0,Math.max(0,room));
    if(!take.length)return;
    const nb=[];
    for(const {file,handle} of take){
      const id=newId();nb.push({id,name:file.name,size:file.size,offset:0});
      if(handle)await saveHandle(keyOf(work.id,id),handle);
      await setFile(id,file,handle);
    }
    saveMeta([...backups0,...nb]);
  };
  const pick=async(inputEl)=>{
    try{
      if(canPick())await add(await pickAudioMany());
      else inputEl&&inputEl.click();
    }catch(e){if(e.name!=='AbortError')setErr&&setErr(e.message);}
  };
  // פתיחה מחדש של קובץ שכבר רשום בעבודה (אחרי רענון או במחשב אחר)
  const reopen=async(id,inputEl,newFile)=>{
    try{
      if(newFile){await setFile(id,newFile,null);return;}
      const h=files[id]&&files[id].handle;
      if(h){const f=await reopenHandle(h);if(f){await setFile(id,f,h);return;}}
      if(canPick()){const [r]=await pickAudioMany();if(r){await saveHandle(keyOf(work.id,id),r.handle);await setFile(id,r.file,r.handle);}}
      else inputEl&&inputEl.click();
    }catch(e){if(e.name!=='AbortError')setErr&&setErr(e.message);}
  };
  const remove=id=>{
    if(id===activeId)apply('main',0);
    const f=files[id];if(f&&f.url)URL.revokeObjectURL(f.url);
    setFiles(s=>{const n={...s};delete n[id];return n;});
    saveMeta(backups0.filter(b=>b.id!==id));
  };

  return {canPick:canPick(),list,activeId,active,activeUrl,switchTo,cycle,nudge,calibrate,setOffset,add,pick,reopen,remove,max:MAX_BACKUPS,isVid};
}
