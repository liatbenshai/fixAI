'use client';
/* טופס השדות של דף הייצוא: מה שהמערכת מצאה בדף ({{סוג ישיבה}}, "מספר תיק:"...).
   own: הערכים של העבודה (או של התיקייה). inherited: הערכים של התיקייה, שמוצגים כברירת מחדל. */
import {useEffect,useState} from 'react';
import {templateFields,isDateField,baseOfHeb,outValue} from '../lib/fields.js';
import {parseDate,isoDate,hebDate,gregDate} from '../lib/hebdate.js';
import {isListField,commaStyleOf} from '../lib/people.js';
import {defText} from '../lib/template.js';
import ListField from './ListField.js';

export function useTemplateFields(settings,id,stamp){
  const [f,setF]=useState([]);
  useEffect(()=>{let live=true;templateFields(settings,id).then(x=>{if(live)setF(x);}).catch(()=>{if(live)setF([]);});return()=>{live=false;};
  // eslint-disable-next-line
  },[id,stamp,settings.template&&settings.template.name]);
  return f;
}

// dateDefault: תאריך ההקלטה שנשמר בעבודה (מהשם של הקובץ או מהסקירה), כשלא בחרו תאריך כאן
export default function FieldsForm({fields,own,inherited={},onCommit,compact=false,from='',dateDefault=''}){
  const [loc,setLoc]=useState(own||{});
  useEffect(()=>{setLoc(own||{});},[JSON.stringify(own||{})]);
  if(!fields.length)return null;
  const names=fields.map(f=>f.name);
  const comma=commaStyleOf(fields.filter(f=>isListField(f.name,f.def)).map(f=>f.def));
  const all={...inherited,...Object.fromEntries(Object.entries(loc).filter(([,v])=>v!==''&&v!=null))};
  const commit=(k,v)=>{const n={...loc,[k]:v};if(v===''||v==null)delete n[k];setLoc(n);onCommit(n);};
  return (
    <div className={'fieldsform'+(compact?' compact':'')}>
      {fields.map(({name,main,def})=>{
        if(main){
          const v=all[name]||dateDefault;const d=parseDate(v);
          return <div key={name} className="ff-row ff-main"><label>{name}</label>
            <input type="date" value={parseDate(loc[name])?isoDate(parseDate(loc[name])):(d?isoDate(d):'')} onChange={e=>commit(name,e.target.value)}/>
            <div className="ff-auto">{d?<>יום <b>{new Intl.DateTimeFormat('he',{weekday:'long'}).format(d).replace(/^יום\s*/,'')}</b> · עברי: <b>{hebDate(d)}</b> · לועזי: <b>{gregDate(d)}</b></>:'בלי תאריך ייכנס התאריך של היום'}</div></div>;
        }
        // "X עברי" כש-X כבר בטופס: מחושב לבד
        const base=baseOfHeb(name);
        if(isDateField(name)&&base!==name&&names.includes(base)&&!loc[name])
          return <div key={name} className="ff-row"><label>{name}</label><div className="ff-auto">{outValue(name,all)||'יחושב מ"'+base+'"'}</div></div>;
        const inh=inherited[name];
        const ph=inh?(from?'מ'+from+': ':'')+outValue(name,inherited):def?'מהדף: '+def:'';
        if(isDateField(name)){
          const d=parseDate(loc[name]);
          return <div key={name} className="ff-row"><label>{name}</label>
            <input type="date" value={d?isoDate(d):''} onChange={e=>commit(name,e.target.value)} title={ph}/>
            <div className="ff-auto">{all[name]?'יוצא: '+outValue(name,all):ph?ph:''}</div></div>;
        }
        // רשימת אנשים (נוכחים, משתתפים...): שורה לכל אחד, שם ותפקיד
        if(isListField(name,def))
          return <div key={name} className="ff-row ff-list"><label>{name}</label>
            <ListField comma={comma} value={loc[name]||''} def={def} from={inh?from:''} placeholderText={inh?outValue(name,inherited):defText(def)}
              onCommit={v=>commit(name,v)}/></div>;
        return <div key={name} className="ff-row"><label>{name}</label>
          <textarea rows={Math.max(1,String(loc[name]||'').split('\n').length)} className="ff-text" value={loc[name]||''} placeholder={ph}
            title="Enter מוסיף שורה (למשל רשימת נוכחים, שורה לכל אחד). Ctrl+Enter שומר."
            onChange={e=>setLoc({...loc,[name]:e.target.value})}
            onBlur={e=>{if((own||{})[name]!==e.target.value)commit(name,e.target.value.trim());}}
            onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))e.target.blur();}}/></div>;
      })}
    </div>
  );
}
