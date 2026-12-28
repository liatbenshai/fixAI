'use client';
// דפי המקליט המקוריים (צילום או PDF), שנשמרים במחשב בלבד (IndexedDB), לפי מזהה העבודה.
// PDF מומר לתמונה אחת לכל עמוד כבר בקליטה, כך שהתצוגה והסימון עובדים אותו דבר על הכול.
const DB='timlul-recpages',STORE='p';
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
export const getPages=async id=>{try{return (await tx('readonly',st=>st.get(id)))||[];}catch(e){return [];}};
export const putPages=async(id,pages)=>tx('readwrite',st=>st.put(pages,id));
export const delPages=async id=>{try{await tx('readwrite',st=>st.delete(id));}catch(e){}};

const MAX=2600;
const toBlob=c=>new Promise(ok=>c.toBlob(ok,'image/jpeg',0.88));
async function imageBlob(file){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=url;});
    const k=Math.min(1,MAX/Math.max(img.width,img.height));
    const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return toBlob(c);
  }finally{URL.revokeObjectURL(url);}
}
async function pdfBlobs(file){
  const pdfjs=await import('pdfjs-dist/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
  const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),wasmUrl:'/pdfjs/wasm/',cMapUrl:'/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdfjs/standard_fonts/',iccUrl:'/pdfjs/iccs/'}).promise;
  const out=[];
  for(let n=1;n<=doc.numPages;n++){
    const page=await doc.getPage(n);
    const v0=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:Math.min(3,MAX/Math.max(v0.width,v0.height))});
    const c=document.createElement('canvas');c.width=Math.round(viewport.width);c.height=Math.round(viewport.height);
    await page.render({canvasContext:c.getContext('2d'),canvas:c,viewport}).promise;
    out.push(await toBlob(c));
  }
  return out;
}
// קבצים (צילומים ו-PDF) -> [{name, blob}] עמוד לעמוד. קבצי אקסל מדלגים
export async function pagesFromFiles(files){
  const out=[];
  for(const f of files){
    const nm=f.name||'דף';
    if(/pdf$/i.test(f.type)||/\.pdf$/i.test(nm)){
      const bl=await pdfBlobs(f);bl.forEach((blob,i)=>out.push({name:nm+(bl.length>1?' · עמוד '+(i+1):''),blob}));
    }else if(/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic)$/i.test(nm)){
      out.push({name:nm,blob:await imageBlob(f)});
    }
  }
  return out;
}
export async function addPages(id,files){
  const add=await pagesFromFiles(files);
  if(!add.length)return 0;
  await putPages(id,[...(await getPages(id)),...add]);
  return add.length;
}
