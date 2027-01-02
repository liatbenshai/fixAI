// מאגר ניסיוני מקומי בלבד; אין Supabase, אין שמע גולמי ואין סנכרון.
import {mergeSamples,validSample,sampleId} from './memorySamples.js';
const DB='fixai-speaker-memory-v2',STORE='clients';
export const emptyMemory=()=>({revision:0,samples:[]});
function openDb(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    r.onblocked=()=>reject(new Error('מאגר זיכרון הקול חסום בדפדפן.'));
  });
}
function clean(raw,scope){
  return {revision:Number.isSafeInteger(raw?.revision)&&raw.revision>=0?raw.revision:0,
    samples:Array.isArray(raw?.samples)?raw.samples.filter(s=>validSample(s,scope)):[]};
}
async function transaction(scope,mode,change){
  if(!scope)throw new Error('לא נבחרה תיקיית לקוח תקפה.');
  const db=await openDb();
  try{return await new Promise((resolve,reject)=>{
    const t=db.transaction(STORE,mode),store=t.objectStore(STORE),r=store.get(scope);
    let result;
    r.onsuccess=()=>{
      try{
        const current=clean(r.result,scope);
        if(!change){result=current;return;}
        const next=change(current);
        const changed=next.samples.length!==current.samples.length;
        const record={revision:current.revision+(changed?1:0),samples:next.samples};
        if(changed)store.put(record,scope);result={...next,revision:record.revision};
      }catch(e){t.abort();reject(e);}
    };
    t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('הפעולה בוטלה.'));
  });}finally{db.close();}
}
export const readMemory=scope=>transaction(scope,'readonly');
export const rememberSamples=(scope,added)=>transaction(scope,'readwrite',m=>mergeSamples(m.samples,added,scope));
export const forgetMemory=(scope,identity=null)=>transaction(scope,'readwrite',m=>({samples:identity?m.samples.filter(s=>s.identity!==identity):[]}));
export const forgetSample=(scope,id)=>transaction(scope,'readwrite',m=>({samples:m.samples.filter(s=>sampleId(s)!==id)}));
export const forgetSamples=(scope,ids)=>transaction(scope,'readwrite',m=>({samples:m.samples.filter(s=>!ids.includes(sampleId(s)))}));
