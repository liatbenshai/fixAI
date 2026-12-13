'use client';
// שדות "תמלול חלקי": מנקודת זמן עד נקודת זמן (mm:ss או hh:mm:ss). ריק = כל ההקלטה.
import {useState} from 'react';
import {clock,parseClock} from '../../lib/range.js';

export default function RangeInputs({range,onChange,compact}){
  const [s,setS]=useState(range&&range.start?clock(range.start):'');
  const [e,setE]=useState(range&&range.end?clock(range.end):'');
  const [bad,setBad]=useState('');
  const commit=(sv,ev)=>{
    const a=parseClock(sv),b=parseClock(ev);
    if((sv.trim()&&a==null)||(ev.trim()&&b==null)){setBad('פורמט שעה לא תקין (למשל 12:30 או 01:12:30)');return;}
    if(b!=null&&b<=(a||0)){setBad('נקודת הסיום חייבת להיות אחרי ההתחלה');return;}
    setBad('');onChange(sv,ev);
  };
  return <span className="range-in" dir="ltr" style={{display:'inline-flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
    <span dir="rtl">{compact?'תמלול חלקי:':'תמלול חלקי (לא חובה), מנקודת זמן'}</span>
    <input className="search" style={{width:90}} placeholder="00:00:00" value={s} onChange={x=>setS(x.target.value)} onBlur={()=>commit(s,e)} title="נקודת התחלה, mm:ss או hh:mm:ss"/>
    <span dir="rtl">עד</span>
    <input className="search" style={{width:90}} placeholder="00:00:00" value={e} onChange={x=>setE(x.target.value)} onBlur={()=>commit(s,e)} title="נקודת סיום, mm:ss או hh:mm:ss"/>
    {bad&&<span dir="rtl" className="err" style={{color:'#e57373',fontSize:'.8rem'}}>{bad}</span>}
  </span>;
}
