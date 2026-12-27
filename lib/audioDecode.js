// פענוח קובץ ההקלטה לשמע גולמי 16kHz חד-ערוצי, בדפדפן (ההקלטה לא יוצאת מהמחשב). מתאים לקבצים עד כ-45MB.
export const DECODE_MAX_MB=45;
export async function decode16k(file){
  const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const ctx=new OAC(1,16000,16000);
  const buf=await ctx.decodeAudioData(await file.arrayBuffer());
  const n=buf.numberOfChannels,len=buf.length,out=new Float32Array(len);
  for(let c=0;c<n;c++){const d=buf.getChannelData(c);for(let k=0;k<len;k++)out[k]+=d[k]/n;}
  return out;
}
// קטע מהשמע כ-base64 של int16
export function pcmB64(data,a,b){
  const s=Math.max(0,Math.floor(a*16000)),e=Math.min(data.length,Math.floor(b*16000));
  const i16=new Int16Array(Math.max(0,e-s));
  for(let k=0;k<i16.length;k++){const v=Math.max(-1,Math.min(1,data[s+k]));i16[k]=v<0?v*32768:v*32767;}
  const u=new Uint8Array(i16.buffer);let str='';
  for(let k=0;k<u.length;k+=0x8000)str+=String.fromCharCode.apply(null,u.subarray(k,k+0x8000));
  return btoa(str);
}
