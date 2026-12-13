'use client';
// שדות "תמלול חלקי": מ- נקודת התחלה, עד- נקודת סיום (mm:ss או hh:mm:ss). ריק = כל ההקלטה.
// getCur (לא חובה): מחזיר את הזמן הנוכחי בנגן, ואז מופיעים כפתורי "קבע כאן".
import {useState} from 'react';
import {clock,parseClock} from '../../lib/range.js';

export default function RangeInputs({range,onChange,compact,getCur}){
  const [s,setS]=useState(range&&range.start?clock(range.start):'');
  const [e,setE]=useState(range&&range.end?clock(range.end):'');
  const [bad,setBad]=useState('');
  const commit=(sv,ev)=>{
    const a=parseClock(sv),b=parseClock(ev);
    if((sv.trim()&&a==null)||(ev.trim()&&b==null)){setBad('פורמט שעה לא תקין (למשל 12:30 או 01:12:30)');return;}
    if(b!=null&&b<=(a||0)){setBad('נקודת הסיום חייבת להיות אחרי ההתחלה');return;}
    setBad('');onChange(sv,ev);
  };
  const setHere=which=>{
    const t=clock(getCur?getCur():0);
    if(which==='s'){setS(t);commit(t,e);}else{setE(t);commit(s,t);}
  };
  const clear=()=>{setS('');setE('');setBad('');onChange('','');};
  const field=(label,val,set,which,tip)=><>
    <b className="rg-lbl">{label}</b>
    <input className="search" dir="ltr" style={{width:90,textAlign:'center'}} placeholder="00:00:00" value={val} onChange={x=>set(x.target.value)} onBlur={()=>commit(which==='s'?val:s,which==='e'?val:e)} title={tip}/>
    {getCur&&<button type="button" className="lnk rg-here" onClick={()=>setHere(which)} title="ממלא את השדה בזמן שבו עומדת ההקלטה עכשיו">קבע כאן</button>}
  </>;
  return <span className="range-in" dir="rtl" style={{display:'inline-flex',gap:8,alignItems:'center',flexWrap:'wrap',justifyContent:'center'}}>
    <span>{compact?'תמלול חלקי:':'תמלול חלקי (לא חובה)'}</span>
    {field('מ-',s,setS,'s','נקודת התחלה, mm:ss או hh:mm:ss')}
    {field('עד',e,setE,'e','נקודת סיום, mm:ss או hh:mm:ss')}
    {(s||e)&&<button type="button" className="lnk rg-clear" onClick={clear} title="מחיקת הטווח: מתמללים את כל ההקלטה">ניקוי</button>}
    {bad&&<span className="err" style={{color:'#e57373',fontSize:'.8rem'}}>{bad}</span>}
  </span>;
}
