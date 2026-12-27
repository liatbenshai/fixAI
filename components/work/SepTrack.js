'use client';
// שורת נגן לדובר אחד אחרי ההפרדה: ▶/■, שם, גל קול (עם התקדמות), משך והורדה.
import {useMemo} from 'react';
import {peaks,encodeWav,SEP_RATE} from '../../lib/overlapSep.js';
const mmss=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');

export default function SepTrack({name,data,playing,p,onToggle,fileName}){
  const bars=useMemo(()=>peaks(data,48),[data]);
  const dur=data.length/SEP_RATE;
  const download=()=>{
    const url=URL.createObjectURL(new Blob([encodeWav(data)],{type:'audio/wav'}));
    const a=document.createElement('a');a.href=url;a.download=fileName+'.wav';document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  };
  return (
    <div className={'sep-track'+(playing?' on':'')} dir="ltr">
      <button type="button" className="sep-play" onClick={onToggle} title={playing?'עצירה':'השמעה'} aria-label={(playing?'עצירת ':'השמעת ')+name}>{playing?'■':'▶'}</button>
      <div className="sep-name" dir="rtl" title={name}>{name}</div>
      <div className="sep-wave" aria-hidden="true">
        {bars.map((v,i)=><i key={i} className={playing&&i/bars.length<=p?'done':''} style={{height:Math.max(8,Math.round(v*100))+'%'}}/>)}
      </div>
      <span className="sep-dur">{mmss(dur)}</span>
      <button type="button" className="sep-dl" onClick={download} title="הורדה כקובץ WAV" aria-label={'הורדת '+name}>⬇</button>
    </div>
  );
}
