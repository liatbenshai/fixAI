'use client';
// כשהדפדפן לא מנגן את ההקלטה (למשל WMA): המרה ל-MP3 בתוך האפליקציה, בדפדפן. ההקלטה לא יוצאת מהמחשב.
import {useState} from 'react';

export default function ConvertAudio({file,onDone}){
  const [st,setSt]=useState({busy:false,p:0,err:'',out:null,url:''});
  if(!file)return null;
  async function go(){
    setSt({busy:true,p:0,err:'',out:null,url:''});
    try{
      const {convertToMp3}=await import('../../lib/ffmpegSlice.js');
      const out=await convertToMp3(file,p=>setSt(s=>({...s,p})));
      setSt({busy:false,p:1,err:'',out,url:''});
      onDone(out);
    }catch(e){setSt({busy:false,p:0,err:'ההמרה נכשלה: '+(e&&e.message||e),out:null,url:''});}
  }
  return (
    <div style={{marginTop:6}}>
      {!st.busy&&!st.out&&<button className="btn btn-primary btn-sm" onClick={go} title="ההמרה נעשית בדפדפן, ההקלטה לא יוצאת מהמחשב. הורדה חד-פעמית של רכיב ההמרה (כ-30MB), והמרה של שעה לוקחת בערך דקה">המרה ל-MP3 כאן</button>}
      {st.busy&&<span className="hint">ממירה… {Math.round(st.p*100)}% (אפשר להישאר בעמוד)</span>}
      {st.err&&<span className="err"> {st.err}</span>}
    </div>
  );
}
