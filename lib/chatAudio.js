'use client';
/* חיבור כל ההקלטות הקוליות של צ'אט לקובץ שמע אחד (WAV, מונו) לתמלול ברצף.
   כל הקלטה נפענחת בדפדפן (Chrome או Edge קוראים opus של וואטסאפ), ובין הקלטות יש שתיקה קצרה.
   קובץ ארוך מדי מתחלק לכמה קבצים, כל אחד עבודה משלו. */
export const RATE=22050,GAP=1.5,MAX_SEC=3600;

function wavBlob(chunks,samples,rate){
  const h=new DataView(new ArrayBuffer(44));
  const w=(o,s)=>{for(let i=0;i<s.length;i++)h.setUint8(o+i,s.charCodeAt(i));};
  w(0,'RIFF');h.setUint32(4,36+samples*2,true);w(8,'WAVE');w(12,'fmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);
  h.setUint32(24,rate,true);h.setUint32(28,rate*2,true);h.setUint16(32,2,true);h.setUint16(34,16,true);w(36,'data');h.setUint32(40,samples*2,true);
  return new Blob([h.buffer,...chunks],{type:'audio/wav'});
}
// items: [{n,name,getBlob:async()=>Blob}]. מחזיר {groups:[{blob,items:[{n,start,dur}],total}],failed:[{n,name,error}]}
export async function joinAudio(items,{onProgress,maxSec=MAX_SEC}={}){
  const Ctx=window.AudioContext||window.webkitAudioContext;
  const ctx=new Ctx({sampleRate:RATE});
  const groups=[];const failed=[];
  let cur=null;
  const flush=()=>{if(cur&&cur.items.length){groups.push({blob:wavBlob(cur.chunks,cur.samples,RATE),items:cur.items,total:cur.samples/RATE});}cur=null;};
  try{
    for(let i=0;i<items.length;i++){
      const it=items[i];
      onProgress&&onProgress(i,items.length,it.name);
      let pcm;
      try{
        const buf=await ctx.decodeAudioData(await (await it.getBlob()).arrayBuffer());
        const len=buf.length,ch=buf.numberOfChannels,out=new Int16Array(len);
        for(let k=0;k<len;k++){let v=0;for(let c=0;c<ch;c++)v+=buf.getChannelData(c)[k];v/=ch;out[k]=Math.max(-1,Math.min(1,v))*32767;}
        pcm=out;
      }catch(e){failed.push({n:it.n,name:it.name,error:e.message||'לא נפענח'});continue;}
      if(cur&&cur.samples/RATE+pcm.length/RATE>maxSec)flush();
      if(!cur)cur={chunks:[],samples:0,items:[]};
      const start=cur.samples/RATE;
      cur.chunks.push(pcm);cur.samples+=pcm.length;
      cur.items.push({n:it.n,start,dur:pcm.length/RATE});
      const gap=new Int16Array(Math.round(GAP*RATE));cur.chunks.push(gap);cur.samples+=gap.length;
    }
    flush();
  }finally{ctx.close&&ctx.close();}
  return {groups,failed};
}
