'use client';
// גיבוי מקומי של נוסח העבודה, בתוך הדפדפן (IndexedDB), לפני כל שמירה לענן.
// אם השמירה לענן נכשלת או שהחלון נסגר באמצע, הגיבוי נשאר ומוצע לשחזר אותו.
const DB='timlul-drafts',STORE='d';
let dbp=null;
function idb(){
  if(!dbp)dbp=new Promise((res,rej)=>{
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
    r.onsuccess=()=>res(r.result);r.onerror=()=>{dbp=null;rej(r.error);};
  });
  return dbp;
}
async function tx(mode,fn){
  const db=await idb();
  return new Promise((res,rej)=>{
    const t=db.transaction(STORE,mode);const req=fn(t.objectStore(STORE));
    t.oncomplete=()=>res(req&&req.result);t.onerror=()=>rej(t.error);
  });
}
export async function putDraft(id,d){try{await tx('readwrite',st=>st.put(d,id));}catch(e){}}
export async function getDraft(id){try{return await tx('readonly',st=>st.get(id));}catch(e){return null;}}
export async function delDraft(id){try{await tx('readwrite',st=>st.delete(id));}catch(e){}}
