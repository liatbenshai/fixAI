'use client';
// כשהדפדפן לא מנגן את ההקלטה (למשל WMA): המרה ל-MP3 בתוך האפליקציה, בדפדפן. ההקלטה לא יוצאת מהמחשב.
import {useState} from 'react';

export default function ConvertAudio({file,onDone}){
  const [st,setSt]=useState({busy:false,p:0,err:'',out:null,url:''});
  if(!file)return null;
  async function go(){
    setSt({busy:true,p:0,err:'',out:null,url:''});
    try{
      // קודם בוחרים איפה לשמור (צריך לחיצה), ואחר כך ההמרה רצה ונכתבת לשם. כך ההקלטה נשארת MP3 והעבודה נפתחת ממנו
      let handle=null;
      if(typeof window.showSaveFilePicker==='function'){
        try{handle=await window.showSaveFilePicker({suggestedName:file.name.replace(/\.[^.]+$/,'')+'.mp3',types:[{description:'MP3',accept:{'audio/mpeg':['.mp3']}}]});}
        catch(e){if(e&&e.name==='AbortError'){setSt({busy:false,p:0,err:'',out:null,url:''});return;}}
      }
      setSt({busy:true,p:0,err:'',out:null,url:''});
      const {convertToMp3}=await import('../../lib/ffmpegSlice.js');
      const out=await convertToMp3(file,p=>setSt(s=>({...s,p})));
      if(handle){const w=await handle.createWritable();await w.write(out);await w.close();}
      setSt({busy:false,p:1,err:'',out,url:''});
      onDone(handle?await handle.getFile():out,handle);
    }catch(e){setSt({busy:false,p:0,err:'ההמרה נכשלה: '+(e&&e.message||e),out:null,url:''});}
  }
  return (
    <div style={{marginTop:6}}>
      {!st.busy&&!st.out&&<button className="btn btn-primary btn-sm" onClick={go} title="בוחרים איפה לשמור את ה-MP3, ואז ההמרה רצה בדפדפן (ההקלטה לא יוצאת מהמחשב). מעכשיו העבודה נפתחת מה-MP3, בלי המרה חוזרת. רכיב ההמרה (כ-30MB) יורד פעם אחת">המרה ל-MP3 כאן</button>}
      {st.busy&&<span className="hint">ממירה… {Math.round(st.p*100)}% (אפשר להישאר בעמוד)</span>}
      {st.err&&<span className="err"> {st.err}</span>}
    </div>
  );
}
