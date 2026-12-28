'use client';
// דיון אחד בכמה קבצי קול עוקבים (work.meta.parts): הקובץ הראשי הוא חלק 1, והחלקים הבאים באים אחריו.
// לנגן, לתמלול ולייצוא זה ציר זמן אחד: זמן בחלק 2 = אורך חלק 1 + הזמן בתוך החלק. בכל רגע נטען קובץ אחד בלבד.
// ההחלפה נעשית דרך currentTime/duration של האלמנט (install ב-useTracks), ולכן פדל, חותמות זמן וקפיצות לא משתנים.
import {useEffect,useRef,useState} from 'react';
import {canPick,pickAudioMany,reopenHandle,loadHandle,saveHandle,audioDuration} from '../../lib/audio.js';
import {fmtTime} from '../../lib/doc.js';
import {install} from './useTracks.js';

export const MAX_PARTS=11; // חלק 1 + עד 11 חלקים נוספים
const keyOf=(wid,id)=>wid+':p:'+id;
const newId=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);

export default function useParts({au,work,onSave,setErr}){
  const parts0=(work.meta&&work.meta.parts)||[];
  const part0Dur=(work.meta&&work.meta.part0Dur)||0;
  const [files,setFiles]=useState({});   // id -> {url,file,handle}
  const [seg,setSeg]=useState(0);
  const filesRef=useRef(files);filesRef.current=files;
  const metaRef=useRef(work.meta);metaRef.current=work.meta;
  const partsRef=useRef(parts0);partsRef.current=parts0;

  const segs=[];
  if(parts0.length&&part0Dur){let t=part0Dur;segs.push({start:0,dur:part0Dur});parts0.forEach(p=>{segs.push({start:t,dur:p.dur||0});t+=p.dur||0;});}
  const total=segs.length?segs[segs.length-1].start+segs[segs.length-1].dur:0;
  const list=parts0.map((p,i)=>({...p,label:'חלק '+(i+2),start:segs[i+1]?segs[i+1].start:0,...(files[p.id]||{}),loaded:!!(files[p.id]&&files[p.id].url)}));
  const cur=seg>0&&list[seg-1]&&list[seg-1].loaded?list[seg-1]:null;
  const partUrl=cur?cur.url:null;
  const segsRef=useRef(segs);segsRef.current=segs;

  const goSeg=(i,t,forcePlay)=>{
    const x=au.current;if(!x)return;
    if(x.__fxActive){setErr&&setErr('אי אפשר לעבור בין קבצים בזמן שמנגנים גיבוי. חוזרים לראשית.');return;}
    if(i>0){const p=partsRef.current[i-1];const f=p&&filesRef.current[p.id];
      if(!f||!f.url){setErr&&setErr('הקובץ של חלק '+(i+1)+' עוד לא נפתח במחשב הזה. לוחצים עליו בשורת ההקלטות ובוחרים את הקובץ.');return;}}
    const was=forcePlay||!x.paused;
    x.__fxSeg=i;x.__fxPend=Math.max(0,t||0);
    const go=()=>{x.removeEventListener('loadedmetadata',go);if(x.__fxPend==null)return;const v=x.__fxPend;x.__fxPend=null;x.__fxSetNative(Math.max(0,v||0));if(was)x.play().catch(()=>{});};
    x.addEventListener('loadedmetadata',go);
    setSeg(i);
  };
  const goRef=useRef(goSeg);goRef.current=goSeg;

  useEffect(()=>{ // מחבר את האלמנט (נבדק בכל רינדור כי האלמנט מוחלף בין audio ל-video)
    const x=au.current;if(!x)return;install(x);
    x.__fxSegs=segs.length>1?segs:null;
    x.__fxGoSeg=(i,t)=>goRef.current(i,t);
    if(!segs.length&&x.__fxSeg){x.__fxSeg=0;x.__fxPend=null;}
  });
  useEffect(()=>{if(seg>parts0.length)setSeg(0);},[parts0.length]);   // החלק הוסר

  // טעינה אוטומטית של קבצים שכבר אושרו בדפדפן הזה
  useEffect(()=>{
    let dead=false;
    (async()=>{
      for(const p of parts0){
        try{
          const h=await loadHandle(keyOf(work.id,p.id));if(!h||dead)continue;
          setFiles(f=>f[p.id]?f:{...f,[p.id]:{handle:h}});
          if(await h.queryPermission({mode:'read'})==='granted'&&!dead)setFile(p.id,await h.getFile(),h);
        }catch(e){}
      }
    })();
    return ()=>{dead=true;};
    // eslint-disable-next-line
  },[work.id]);
  useEffect(()=>()=>{Object.values(filesRef.current).forEach(f=>f.url&&URL.revokeObjectURL(f.url));},[]);

  const setFile=(id,file,handle)=>{
    const url=URL.createObjectURL(file);
    setFiles(f=>{if(f[id]&&f[id].url)URL.revokeObjectURL(f[id].url);return {...f,[id]:{url,file,handle}};});
  };
  // שומר את החלקים וגם את אורך ההקלטה הכולל (נכנס לייצוא)
  const saveParts=(parts,p0)=>{
    const t=(p0||0)+parts.reduce((a,p)=>a+(p.dur||0),0);
    const m={...(metaRef.current||{}),parts,part0Dur:parts.length?p0:0};
    if(parts.length){m.duration=t;m.fLen=fmtTime(t,true);}
    else if(p0){m.duration=p0;m.fLen=fmtTime(p0,true);}
    return onSave({meta:m}).catch(()=>{});
  };

  // המשך אחרי סוף חלק: עוברים לחלק הבא וממשיכים לנגן
  const onEnded=()=>{const x=au.current;if(!x||x.__fxActive)return;const i=x.__fxSeg||0;if(i<partsRef.current.length)goRef.current(i+1,0,true);};

  const add=async sets=>{ // [{file,handle}] לפי הסדר
    const x=au.current;
    const p0=part0Dur||(x&&x.__fxRawDur&&x.__fxRawDur())||0;
    if(!p0||!isFinite(p0)){setErr&&setErr('קודם צריך לפתוח את ההקלטה הראשונה, ואז להוסיף את ההמשך.');return;}
    const take=sets.slice(0,Math.max(0,MAX_PARTS-parts0.length));if(!take.length)return;
    const np=[];
    for(const {file,handle} of take){
      const id=newId();const dur=await audioDuration(file);
      if(!dur){setErr&&setErr('לא הצלחתי לקרוא את האורך של '+file.name);continue;}
      np.push({id,name:file.name,size:file.size,dur});
      if(handle)await saveHandle(keyOf(work.id,id),handle);
      setFile(id,file,handle);
    }
    if(np.length)await saveParts([...parts0,...np],p0);
  };
  const pick=async inputEl=>{
    try{if(canPick())await add(await pickAudioMany());else inputEl&&inputEl.click();}
    catch(e){if(e.name!=='AbortError')setErr&&setErr(e.message);}
  };
  const reopen=async(id,inputEl,newFile)=>{
    try{
      if(newFile){setFile(id,newFile,null);return;}
      const h=files[id]&&files[id].handle;
      if(h){const f=await reopenHandle(h);if(f){setFile(id,f,h);return;}}
      if(canPick()){const [r]=await pickAudioMany();if(r){await saveHandle(keyOf(work.id,id),r.handle);setFile(id,r.file,r.handle);}}
      else inputEl&&inputEl.click();
    }catch(e){if(e.name!=='AbortError')setErr&&setErr(e.message);}
  };
  const remove=id=>{
    const i=parts0.findIndex(p=>p.id===id);
    const x=au.current;
    if(x&&seg>0&&seg-1>=i){goSeg(Math.max(0,i),0);}   // עומדים בחלק שמוסר או אחריו: חוזרים לחלק שלפניו
    const f=files[id];if(f&&f.url)URL.revokeObjectURL(f.url);
    setFiles(s=>{const n={...s};delete n[id];return n;});
    saveParts(parts0.filter(p=>p.id!==id),part0Dur);
  };
  const move=(id,d)=>{
    const i=parts0.findIndex(p=>p.id===id),j=i+d;if(i<0||j<0||j>=parts0.length)return;
    const a=[...parts0];[a[i],a[j]]=[a[j],a[i]];saveParts(a,part0Dur);
  };

  return {canPick:canPick(),list,seg,partUrl,total,max:MAX_PARTS,add,pick,reopen,remove,move,onEnded,goTo:i=>{const x=au.current;if(x&&segs[i])x.currentTime=segs[i].start;}};
}
