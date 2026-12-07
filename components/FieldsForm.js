'use client';
/* טופס השדות של דף הייצוא: מה שהמערכת מצאה בדף ({{סוג ישיבה}}, "מספר תיק:"...).
   own: הערכים של העבודה (או של התיקייה). inherited: הערכים של התיקייה, שמוצגים כברירת מחדל. */
import {useEffect,useState} from 'react';
import {templateFields,isDateField,baseOfHeb,outValue} from '../lib/fields.js';
import {parseDate,isoDate} from '../lib/hebdate.js';

export function useTemplateFields(settings,id,stamp){
  const [f,setF]=useState([]);
  useEffect(()=>{let live=true;templateFields(settings,id).then(x=>{if(live)setF(x);}).catch(()=>{if(live)setF([]);});return()=>{live=false;};
  // eslint-disable-next-line
  },[id,stamp,settings.template&&settings.template.name]);
  return f;
}

export default function FieldsForm({fields,own,inherited={},onCommit,compact=false,from=''}){
  const [loc,setLoc]=useState(own||{});
  useEffect(()=>{setLoc(own||{});},[JSON.stringify(own||{})]);
  if(!fields.length)return null;
  const names=fields.map(f=>f.name);
  const all={...inherited,...Object.fromEntries(Object.entries(loc).filter(([,v])=>v!==''&&v!=null))};
  const commit=(k,v)=>{const n={...loc,[k]:v};if(v===''||v==null)delete n[k];setLoc(n);onCommit(n);};
  return (
    <div className={'fieldsform'+(compact?' compact':'')}>
      {fields.map(({name})=>{
        // "X עברי" כש-X כבר בטופס: מחושב לבד
        const base=baseOfHeb(name);
        if(isDateField(name)&&base!==name&&names.includes(base)&&!loc[name])
          return <div key={name} className="ff-row"><label>{name}</label><div className="ff-auto">{outValue(name,all)||'יחושב מ"'+base+'"'}</div></div>;
        const inh=inherited[name];
        const ph=inh?(from?'מ'+from+': ':'')+outValue(name,inherited):'';
        if(isDateField(name)){
          const d=parseDate(loc[name]);
          return <div key={name} className="ff-row"><label>{name}</label>
            <input type="date" value={d?isoDate(d):''} onChange={e=>commit(name,e.target.value)} title={ph}/>
            <div className="ff-auto">{all[name]?'יוצא: '+outValue(name,all):ph?ph:''}</div></div>;
        }
        return <div key={name} className="ff-row"><label>{name}</label>
          <input type="text" value={loc[name]||''} placeholder={ph} onChange={e=>setLoc({...loc,[name]:e.target.value})}
            onBlur={e=>{if((own||{})[name]!==e.target.value)commit(name,e.target.value.trim());}}
            onKeyDown={e=>{if(e.key==='Enter')e.target.blur();}}/></div>;
      })}
    </div>
  );
}
