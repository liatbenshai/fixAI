// פענוח קובץ ההקלטה לשמע גולמי 16kHz חד-ערוצי, בדפדפן (ההקלטה לא יוצאת מהמחשב).
// קובץ עד 45MB מפוענח כולו. קובץ גדול יותר: חותכים את הטווח המבוקש (mp3 בקצב קבוע בלבד) ומפענחים רק אותו.
import {mp3Info,byteAt} from './mp3slice.js';
export const DECODE_MAX_MB=45;
async function decodeBuf(ab){
  const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const buf=await new OAC(1,16000,16000).decodeAudioData(ab);
  const n=buf.numberOfChannels,len=buf.length,out=new Float32Array(len);
  for(let c=0;c<n;c++){const d=buf.getChannelData(c);for(let k=0;k<len;k++)out[k]+=d[k]/n;}
  return out;
}
// מחזיר {data, base}: data = השמע, base = השנייה בהקלטה שבה data מתחיל
export async function decodeRange(file,t0,t1,force=false){
  if(!force&&file.size<=DECODE_MAX_MB*1048576)return {data:await decodeBuf(await file.arrayBuffer()),base:0};
  const isMp3=/\.mp3$/i.test(file.name)||file.type==='audio/mpeg';
  const info=isMp3?mp3Info(new Uint8Array(await file.slice(0,65536).arrayBuffer())):{ok:false};
  const base=Math.max(0,t0-1);
  if(!info.ok){   // לא mp3 בקצב קבוע: חיתוך בעזרת ffmpeg בדפדפן (כל פורמט)
    const {sliceWithFfmpeg}=await import('./ffmpegSlice.js');
    return {data:await sliceWithFfmpeg(file,base,t1),base};
  }
  const blob=file.slice(byteAt(info,base),Math.min(file.size,byteAt(info,t1)));
  return {data:await decodeBuf(await blob.arrayBuffer()),base};
}
// קטע מהשמע כ-base64 של int16. a ו-b בשניות של ההקלטה, base = תחילת הנתונים
export function pcmB64(data,a,b,base=0){
  const s=Math.max(0,Math.floor((a-base)*16000)),e=Math.min(data.length,Math.floor((b-base)*16000));
  const i16=new Int16Array(Math.max(0,e-s));
  for(let k=0;k<i16.length;k++){const v=Math.max(-1,Math.min(1,data[s+k]));i16[k]=v<0?v*32768:v*32767;}
  const u=new Uint8Array(i16.buffer);let str='';
  for(let k=0;k<u.length;k+=0x8000)str+=String.fromCharCode.apply(null,u.subarray(k,k+0x8000));
  return btoa(str);
}
