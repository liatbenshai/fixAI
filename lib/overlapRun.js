'use client';
// הפרדת דיבור חופף בדפדפן: לוכד קטע קצר מהקובץ (בלי להעלות אותו לשום מקום) ומריץ מודל הפרדה (ONNX).
// רק המודל וקבצי ההרצה שלו יורדים מהרשת, פעם אחת (המודל נשמר בדפדפן). ההקלטה נשארת במחשב.
import {SEP_RATE,unpackOutputs,levelTo,orderByEnergy,lookSingle,planChunks,stitchChunks} from './overlapSep.js';
import {possibleCoactivity} from './speakerV2/overlapActivity.js';

export const ORT_VER='1.22.0';
export const ORT_BASE='https://cdn.jsdelivr.net/npm/onnxruntime-web@'+ORT_VER+'/dist/';
// מודל SepFormer שאומן על דיבור עם רעש והד (WHAMR!) ב-16kHz, שני דוברים. רישיון Apache 2.0.
export const MODEL_URL='https://huggingface.co/tonythethompson/SepFormer-WhamR16k-ONNX/resolve/main/sepformer.onnx';
export const MODEL_SIZE_MB=101;
const CACHE='fixai-sep-model-v1';

// לוכד את הקטע בזמן אמת (אורך הקטע) מאלמנט שמע נסתר, בקצב 16kHz חד-ערוצי.
export async function captureSegment(file,start,end,onProgress,signal){
  const AC=window.AudioContext||window.webkitAudioContext;
  const ctx=new AC({sampleRate:SEP_RATE});
  const url=URL.createObjectURL(file);
  const el=new Audio();el.preload='auto';el.src=url;
  const chunks=[];
  try{
    await new Promise((res,rej)=>{el.onloadedmetadata=res;el.onerror=()=>rej(new Error('הדפדפן לא הצליח לקרוא את הקובץ'));});
    el.currentTime=start;
    await new Promise(res=>{el.onseeked=res;setTimeout(res,3000);});
    const code=`class Cap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0];if(c&&c.length){const n=c[0].length,m=new Float32Array(n);for(let k=0;k<c.length;k++)for(let j=0;j<n;j++)m[j]+=c[k][j]/c.length;this.port.postMessage(m,[m.buffer]);}return true;}}registerProcessor('fixai-cap',Cap);`;
    const wurl=URL.createObjectURL(new Blob([code],{type:'application/javascript'}));
    await ctx.audioWorklet.addModule(wurl);URL.revokeObjectURL(wurl);
    const src=ctx.createMediaElementSource(el),node=new AudioWorkletNode(ctx,'fixai-cap');
    const mute=ctx.createGain();mute.gain.value=0; // נלכד אבל לא נשמע
    src.connect(node);node.connect(mute);mute.connect(ctx.destination);
    node.port.onmessage=e=>chunks.push(e.data);
    if(ctx.state==='suspended')await ctx.resume();
    await el.play();
    await new Promise((res,rej)=>{
      const t=setInterval(()=>{
        if(signal&&signal.aborted){clearInterval(t);rej(new Error('בוטל'));return;}
        const done=Math.min(1,(el.currentTime-start)/(end-start));
        onProgress&&onProgress(done);
        if(el.currentTime>=end||el.ended){clearInterval(t);res();}
      },150);
    });
    el.pause();
  }finally{
    try{el.pause();}catch(e){}
    URL.revokeObjectURL(url);ctx.close().catch(()=>{});
  }
  const n=chunks.reduce((a,c)=>a+c.length,0),out=new Float32Array(n);
  let o=0;for(const c of chunks){out.set(c,o);o+=c.length;}
  const want=Math.round((end-start)*SEP_RATE);
  return out.length>want?out.subarray(0,want):out;
}

let ortP=null,sessP=null;
async function getOrt(){
  if(!ortP)ortP=import(/* webpackIgnore: true */ ORT_BASE+'ort.wasm.min.mjs').then(o=>{o.env.wasm.wasmPaths=ORT_BASE;o.env.wasm.numThreads=1;return o;});
  return ortP;
}
// המודל נשמר ב-Cache של הדפדפן, כך שההורדה (כ-100MB) קורית פעם אחת בלבד
async function modelBytes(onProgress){
  let cache=null;try{cache=await caches.open(CACHE);}catch(e){}
  if(cache){const hit=await cache.match(MODEL_URL);if(hit)return new Uint8Array(await hit.arrayBuffer());}
  const r=await fetch(MODEL_URL);
  if(!r.ok)throw new Error('לא הצלחתי להוריד את מודל ההפרדה ('+r.status+')');
  const total=+r.headers.get('content-length')||MODEL_SIZE_MB*1048576;
  const rd=r.body.getReader(),parts=[];let got=0;
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;onProgress&&onProgress(Math.min(1,got/total));}
  const buf=new Uint8Array(got);let o=0;for(const p of parts){buf.set(p,o);o+=p.length;}
  if(cache){try{await cache.put(MODEL_URL,new Response(buf,{headers:{'content-type':'application/octet-stream'}}));}catch(e){}}
  return buf;
}
export function getSession(onProgress){
  if(!sessP)sessP=(async()=>{
    const ort=await getOrt();
    const bytes=await modelBytes(onProgress);
    return {ort,s:await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'})};
  })().catch(e=>{sessP=null;throw e;});
  return sessP;
}

// מפריד קטע מנוגן (Float32Array ב-16kHz) בחלונות של 5 שניות, כדי לא לנפח את הזיכרון.
// מחזיר {srcs:[Float32Array,...],single}
export async function separate(mix,onModelProgress,onChunk){
  const {ort,s}=await getSession(onModelProgress);
  const plan=planChunks(mix.length),chunks=[];
  for(let ci=0;ci<plan.length;ci++){
    const [a,b]=plan[ci],part=mix.slice(a,b);
    const res=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',part,[1,part.length])});
    const outs=unpackOutputs(s.outputNames.map(k=>res[k]),part.length);
    if(!outs)throw new Error('פלט המודל בצורה שלא הכרתי');
    chunks.push(outs);
    onChunk&&onChunk((ci+1)/plan.length);
    await new Promise(r=>setTimeout(r,0)); // נותן למסך להתעדכן
  }
  const srcs=plan.length===1?chunks[0]:stitchChunks(plan,chunks,mix.length);
  // בדיקת פעילות לפני איזון: איזון עוצמה מגביר גם שאריות ויכול למחוק הבדל בין המקורות.
  const single=lookSingle(srcs);
  const coactivity=possibleCoactivity(srcs,SEP_RATE);
  const lv=levelTo(mix,orderByEnergy(srcs));
  return {srcs:lv,single,coactivity};
}

// הפרדה בשרת (Modal, כרטיס גרפי): שולח את הקטע בלבד כ-PCM של 16 ביט ומקבל שלושה זרמים:
// שני הדוברים החזקים, ו"שאר" (כל היתר מחוברים). מחזיר {srcs,single,overlap}
export async function serverOn(){
  try{const r=await fetch('/api/separate?warm=1');const j=await r.json();return !!j.on;}catch(e){return false;}
}
export async function separateRemote(mix,signal){
  const pcm=new Int16Array(mix.length);
  for(let i=0;i<mix.length;i++){const v=Math.max(-1,Math.min(1,mix[i]));pcm[i]=v<0?v*32768:v*32767;}
  const r=await fetch('/api/separate',{method:'POST',body:pcm.buffer,signal,headers:{'content-type':'application/octet-stream'}});
  let j=null;try{j=await r.json();}catch(e){}
  if(!r.ok)throw new Error((j&&j.error)||('שרת ההפרדה נכשל ('+r.status+')'));
  const srcs=j.sources.map(b64=>{
    const bin=atob(b64),n=bin.length>>1,o=new Float32Array(n);
    for(let i=0;i<n;i++){let v=bin.charCodeAt(2*i)|(bin.charCodeAt(2*i+1)<<8);if(v&0x8000)v-=0x10000;o[i]=v/32768;}
    return o;
  });
  return {srcs,single:false,overlap:j.overlap_sec};
}
