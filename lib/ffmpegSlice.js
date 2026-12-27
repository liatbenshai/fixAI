'use client';
// חיתוך טווח מהקלטה גדולה בכל פורמט (m4a, wav, wma, ogg, flac, mp4...), בדפדפן: ffmpeg קומפילציית WebAssembly.
// הקובץ מחובר ישירות מהדיסק (בלי להעתיק לזיכרון), וחותכים ממנו רק את הטווח ל-PCM של 16kHz חד-ערוצי.
// ההקלטה לא יוצאת מהמחשב. רק קובץ ההרצה של ffmpeg (כ-30MB) יורד פעם אחת מהרשת, והדפדפן שומר אותו.
const CORE='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
let ffP=null;
async function getFF(){
  if(!ffP)ffP=(async()=>{
    const [{FFmpeg},{toBlobURL}]=await Promise.all([import('@ffmpeg/ffmpeg'),import('@ffmpeg/util')]);
    const ff=new FFmpeg();
    await ff.load({coreURL:await toBlobURL(CORE+'ffmpeg-core.js','text/javascript'),wasmURL:await toBlobURL(CORE+'ffmpeg-core.wasm','application/wasm')});
    return ff;
  })().catch(e=>{ffP=null;throw e;});
  return ffP;
}
// מחזיר Float32Array של הטווח t0..t1 (שניות), 16kHz חד-ערוצי
export async function sliceWithFfmpeg(file,t0,t1){
  const ff=await getFF();
  const dir='/in',out='/out.pcm';
  try{await ff.createDir(dir);}catch(e){}
  await ff.mount('WORKERFS',{files:[file]},dir);
  try{
    const code=await ff.exec(['-ss',String(t0),'-t',String(Math.max(1,t1-t0)),'-i',dir+'/'+file.name,'-vn','-ac','1','-ar','16000','-f','s16le',out]);
    if(code!==0)throw new Error('ffmpeg לא הצליח לקרוא את הקובץ (קוד '+code+')');
    const bytes=await ff.readFile(out);
    await ff.deleteFile(out);
    const i16=new Int16Array(bytes.buffer,bytes.byteOffset,Math.floor(bytes.byteLength/2)),f=new Float32Array(i16.length);
    for(let k=0;k<f.length;k++)f[k]=i16[k]/32768;
    return f;
  }finally{try{await ff.unmount(dir);}catch(e){}}
}


// עותק לנגינה בלבד, בזיכרון: כשהדפדפן לא מנגן את הפורמט (WMA, AMR, חלק מקבצי הווידאו ועוד).
// לא נשמר בדיסק ולא משנה את הקובץ המקורי. רץ רק כשהנגינה נכשלה.
export async function playableUrl(file,onProgress){
  const ff=await getFF();
  const dir='/in',out='/play.mp3';
  try{await ff.createDir(dir);}catch(e){}
  await ff.mount('WORKERFS',{files:[file]},dir);
  const on=({progress})=>onProgress&&onProgress(Math.max(0,Math.min(1,progress)));
  ff.on('progress',on);
  try{
    const code=await ff.exec(['-i',dir+'/'+file.name,'-vn','-ac','1','-ar','24000','-c:a','libmp3lame','-b:a','48k',out]);
    if(code!==0)throw new Error('ffmpeg לא הצליח לקרוא את הקובץ (קוד '+code+')');
    const bytes=await ff.readFile(out);
    await ff.deleteFile(out);
    return URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));
  }finally{ff.off('progress',on);try{await ff.unmount(dir);}catch(e){}}
}
