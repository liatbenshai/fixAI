'use client';
// ההקלטה נפתחת מהמחשב ומתנגנת בדפדפן. היא לא עולה לשום שרת.
// בכרום ו-Edge נשמרת "ידית" לקובץ, כך שבפעם הבאה אפשר לפתוח אותו שוב בלחיצה אחת.

const DB='timlul-audio',STORE='handles';
function idb(){
  return new Promise((res,rej)=>{
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
  });
}
async function tx(mode,fn){
  const db=await idb();
  return new Promise((res,rej)=>{
    const t=db.transaction(STORE,mode);const st=t.objectStore(STORE);
    const req=fn(st);t.oncomplete=()=>{db.close();res(req&&req.result);};t.onerror=()=>{db.close();rej(t.error);};t.onabort=()=>{db.close();rej(t.error||new Error('הפעולה בוטלה'));};
  });
}
export async function saveHandle(key,handle){try{await tx('readwrite',st=>st.put(handle,key));}catch(e){}}
// מוחק רק את הידית המקומית, לא את קובץ ההקלטה עצמו. כשל נשאר גלוי למשתמשת.
export async function updateRecordingHandle(key,handle){await tx('readwrite',st=>handle?st.put(handle,key):st.delete(key));}
export async function loadHandle(key){try{return await tx('readonly',st=>st.get(key));}catch(e){return null;}}

export const canPick=()=>typeof window!=='undefined'&&'showOpenFilePicker' in window;

// פתיחת קובץ הקלטה. מחזיר {file, handle} או null אם בוטל
export async function pickAudio(){
  const [handle]=await window.showOpenFilePicker({
    types:[{description:'הקלטה',accept:{'audio/*':['.mp3','.m4a','.wav','.ogg','.aac','.wma','.flac','.opus','.webm'],'video/*':['.mp4','.mov','.webm']}}],
    excludeAcceptAllOption:false,multiple:false
  });
  return {file:await handle.getFile(),handle};
}
// פתיחת כמה הקלטות בבת אחת. מחזיר [{file, handle}]
export async function pickAudioMany(){
  const hs=await window.showOpenFilePicker({
    types:[{description:'הקלטות',accept:{'audio/*':['.mp3','.m4a','.wav','.ogg','.aac','.wma','.flac','.opus','.webm'],'video/*':['.mp4','.mov','.webm']}}],
    excludeAcceptAllOption:false,multiple:true
  });
  return Promise.all(hs.map(async handle=>({file:await handle.getFile(),handle})));
}
// פתיחה מחדש של קובץ שכבר נפתח. דורש לחיצה של המשתמשת אם הדפדפן מבקש אישור
export async function reopenHandle(handle){
  if(!handle)return null;
  let p=await handle.queryPermission({mode:'read'});
  if(p!=='granted')p=await handle.requestPermission({mode:'read'});
  if(p!=='granted')return null;
  return await handle.getFile();
}

// אורך ההקלטה בשניות, מתוך הקובץ עצמו
export function audioDuration(file){
  return new Promise(res=>{
    const a=document.createElement('audio');a.preload='metadata';
    const url=URL.createObjectURL(file);
    const done=v=>{URL.revokeObjectURL(url);res(v);};
    a.onloadedmetadata=()=>{
      if(a.duration===Infinity){ // קבצים שהדפדפן לא יודע את אורכם מראש
        a.currentTime=1e9;a.ontimeupdate=()=>{a.ontimeupdate=null;done(a.duration);};
      }else done(a.duration);
    };
    a.onerror=()=>done(null);
    a.src=url;
  });
}
export const mb=n=>n?(n/1048576).toFixed(1)+' MB':'';
