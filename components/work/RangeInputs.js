'use client';
// שדות "תמלול חלקי": כמה קטעים, כל קטע "מ- התחלה עד סיום" (mm:ss או hh:mm:ss). בלי קטעים = כל ההקלטה.
// getCur (לא חובה): מחזיר את הזמן הנוכחי בנגן, ואז מופיעים "קבע כאן" ו"התחל קטע כאן / סיים קטע כאן".
// onChange מקבל את כל השורות [[התחלה,סיום],...] כטקסט.
import {useState} from 'react';
import {clock,parseClock} from '../../lib/range.js';

const rowsOf=ranges=>(ranges||[]).map(r=>[r.start?clock(r.start):'',r.end?clock(r.end):'']);

export default function RangeInputs({ranges,onChange,compact,getCur}){
  const [rows,setRows]=useState(()=>rowsOf(ranges));
  const [open,setOpen]=useState(null);   // התחלה שסומנה בנגן וממתינה לסיום
  const [bad,setBad]=useState('');
  const commit=next=>{
    for(const [sv,ev] of next){
      const a=parseClock(sv),b=parseClock(ev);
      if((sv.trim()&&a==null)||(ev.trim()&&b==null)){setBad('פורמט שעה לא תקין (למשל 12:30 או 01:12:30)');return;}
      if(b!=null&&b<=(a||0)){setBad('בכל קטע נקודת הסיום חייבת להיות אחרי ההתחלה');return;}
    }
    setBad('');onChange(next);
  };
  const edit=(i,k,v)=>setRows(rows.map((r,j)=>j===i?(k?[r[0],v]:[v,r[1]]):r));
  const upd=(i,k,v)=>{const next=rows.map((r,j)=>j===i?(k?[r[0],v]:[v,r[1]]):r);setRows(next);commit(next);};
  const add=()=>setRows([...rows,['','']]);
  const del=i=>{const next=rows.filter((_,j)=>j!==i);setRows(next);commit(next);};
  const clear=()=>{setRows([]);setOpen(null);setBad('');onChange([]);};
  const markStart=()=>{if(getCur)setOpen(getCur());};
  const markEnd=()=>{
    if(!getCur||open==null)return;
    const t=getCur();
    if(t<=open){setBad('הסיום חייב להיות אחרי ההתחלה שסימנת ('+clock(open)+')');return;}
    const next=[...rows,[clock(open),clock(t)]];setRows(next);setOpen(null);commit(next);
  };
  const cell=(i,k,label,tip)=><>
    <b className="rg-lbl">{label}</b>
    <input className="search" dir="ltr" style={{width:90,textAlign:'center'}} placeholder="00:00:00" value={rows[i][k]} onChange={x=>edit(i,k,x.target.value)} onBlur={()=>commit(rows)} title={tip}/>
    {getCur&&<button type="button" className="lnk rg-here" onClick={()=>{const t=clock(getCur());upd(i,k,t);}} title="ממלא את השדה בזמן שבו עומדת ההקלטה עכשיו">קבע כאן</button>}
  </>;
  return <span className="range-in" dir="rtl" style={{display:'inline-flex',flexDirection:'column',gap:6,alignItems:'center'}}>
    <span style={{display:'inline-flex',gap:8,alignItems:'center',flexWrap:'wrap',justifyContent:'center'}}>
      <span>{compact?'תמלול חלקי:':'תמלול חלקי (לא חובה): אפשר לסמן כמה קטעים'}</span>
      {getCur&&(open==null
        ?<button type="button" className="lnk" onClick={markStart} title="מסמן את המקום הנוכחי בהקלטה כתחילת קטע חדש">התחל קטע כאן</button>
        :<><span style={{color:'#ffd27a'}}>קטע נפתח ב-{clock(open)}</span>
          <button type="button" className="lnk" onClick={markEnd} title="סוגר את הקטע במקום הנוכחי ומוסיף אותו לרשימה">סיים קטע כאן</button>
          <button type="button" className="lnk" onClick={()=>setOpen(null)}>ביטול</button></>)}
      <button type="button" className="lnk" onClick={add} title="הוספת שורת קטע ידנית">+ קטע</button>
      {rows.length>0&&<button type="button" className="lnk rg-clear" onClick={clear} title="מחיקת כל הקטעים: מתמללים את כל ההקלטה">ניקוי</button>}
    </span>
    {rows.map((_,i)=><span key={i} style={{display:'inline-flex',gap:8,alignItems:'center',flexWrap:'wrap',justifyContent:'center'}}>
      <span style={{opacity:.7}}>קטע {i+1}</span>
      {cell(i,0,'מ-','נקודת התחלה, mm:ss או hh:mm:ss')}
      {cell(i,1,'עד','נקודת סיום, mm:ss או hh:mm:ss (ריק = עד סוף ההקלטה)')}
      <button type="button" className="lnk" onClick={()=>del(i)} title="מחיקת הקטע" aria-label={'מחיקת קטע '+(i+1)}>✕</button>
    </span>)}
    {bad&&<span className="err" style={{color:'#e57373',fontSize:'.8rem'}}>{bad}</span>}
  </span>;
}
