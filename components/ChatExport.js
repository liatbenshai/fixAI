'use client';
import {useEffect,useMemo,useState} from 'react';
import JSZip from 'jszip';
import {listWorks,getWork} from '../lib/db.js';
import {listTemplates,templateIdFor} from '../lib/templates.js';
import {readParas} from '../lib/doc.js';
import {exportWord} from '../lib/export.js';
import {baseName} from '../lib/folders.js';
import {parseChat,voiceMessages,matchWorks,buildChatParas,dayLabel} from '../lib/whatsappChat.js';

const CHAT_TITLE='תמליל צ\'אט וואטסאפ';

/* ייצוא צ'אט וואטסאפ מלא: מעלים את הצ'אט המיוצא (TXT, או ZIP עם הקבצים), כל ההקלטות הקוליות מותאמות לעבודות
   (לפי שם קובץ ההקלטה), ובקובץ ה-Word ההודעות הרגילות כמו שהן ובמקום כל הקלטה התמליל שלה. */
export default function ChatExport({settings}){
  const [chat,setChat]=useState(null);     // {name,messages,zipAudio:[names]}
  const [works,setWorks]=useState([]);
  const [manual,setManual]=useState({});
  const [tpls,setTpls]=useState([]);
  const [tpl,setTpl]=useState('');
  const [title,setTitle]=useState(CHAT_TITLE);
  const [dates,setDates]=useState(true);
  const [sys,setSys]=useState(true);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState('');
  useEffect(()=>{listWorks().then(setWorks).catch(e=>setMsg(e.message));listTemplates().then(setTpls).catch(()=>{});},[]);
  useEffect(()=>{setTpl(templateIdFor(settings,null)||'');},[settings]);

  async function pick(e){
    const f=e.target.files[0];e.target.value='';if(!f)return;
    setMsg('');setManual({});
    try{
      let text,zipAudio=[];
      if(/\.zip$/i.test(f.name)){
        const zip=await JSZip.loadAsync(await f.arrayBuffer());
        const names=Object.keys(zip.files).filter(n=>!zip.files[n].dir);
        const txt=names.find(n=>/(^|\/)_chat\.txt$/i.test(n))||names.find(n=>/\.txt$/i.test(n));
        if(!txt)throw new Error('לא נמצא קובץ צ\'אט (txt) בתוך ה-ZIP');
        text=await zip.file(txt).async('string');
        zipAudio=names.map(n=>n.replace(/^.*\//,''));
      }else text=(await f.text());
      const {messages}=parseChat(text);
      if(!messages.length)throw new Error('לא זוהו הודעות. צריך קובץ צ\'אט שיוצא מוואטסאפ (ייצוא צ\'אט).');
      setChat({name:baseName(f.name).replace(/^WhatsApp Chat with |^שיחת WhatsApp עם /i,''),messages,zipAudio});
    }catch(er){setMsg(er.message);}
  }

  const voices=useMemo(()=>chat?voiceMessages(chat.messages):[],[chat]);
  const matched=useMemo(()=>chat?matchWorks(chat.messages,works,manual):new Map(),[chat,works,manual]);
  const miss=voices.filter(v=>!matched.has(v.i));

  async function doExport(){
    if(busy||!chat)return;setBusy(true);setMsg('');
    try{
      const transcripts=new Map();
      for(const [i,id] of matched){
        const w=await getWork(id);
        const d=document.createElement('div');d.innerHTML=w.html||'';
        transcripts.set(i,{paras:readParas(d).filter(p=>p.text.trim()),speakers:w.speakers||[]});
      }
      const {paras,missing}=buildChatParas(chat.messages,transcripts,{dates,system:sys});
      const first=chat.messages[0].date,last=chat.messages[chat.messages.length-1].date;
      const warn=await exportWord({settings,paras,templateId:tpl||null,
        info:{fName:'צאט וואטסאפ - '+chat.name,fDate:first===last?dayLabel(first).replace(/^יום \S+, /,''):'',order:'',workName:chat.name,vars:{},fullNames:{},kind:'conv',docTitle:title.trim()===CHAT_TITLE?'':title.trim(),genders:{}}});
      setMsg((warn||'הקובץ ירד.')+(missing.length?` ${missing.length} הקלטות יצאו בלי תמליל ומסומנות בקובץ.`:''));
    }catch(er){setMsg('הייצוא נכשל: '+er.message);}
    setBusy(false);
  }

  return (
    <div className="wrap one"><div className="card">
      <h2>ייצוא צ'אט וואטסאפ מלא</h2>
      <p className="hint">בוואטסאפ: ייצוא צ'אט ← עם מדיה (ZIP) או בלי מדיה (TXT). מתמללים את ההקלטות הקוליות כרגיל, כל אחת כעבודה, ואז כאן הצ'אט מיוצא ל-Word: ההודעות הרגילות כמו שהן, ובמקום כל הקלטה קולית התמליל שלה. ההתאמה לפי שם קובץ ההקלטה (למשל PTT-20261228-WA0001); אם אין שם קובץ אפשר לבחור עבודה ידנית.</p>
      <div className="row"><label className="btn btn-primary">בחירת קובץ הצ'אט (TXT / ZIP)<input type="file" accept=".txt,.zip" hidden onChange={pick}/></label>
        {chat&&<span className="cnt">{chat.name}: {chat.messages.length} הודעות, {voices.length} הקלטות קוליות</span>}</div>
      {chat&&<>
        {chat.zipAudio.length>0&&<p className="hint">ב-ZIP יש {chat.zipAudio.filter(n=>/\.(opus|ogg|m4a|mp3|aac|wav|amr)$/i.test(n)).length} קבצי קול. כדי לתמלל אותם: מפרקים את ה-ZIP ומעלים את הקבצים דרך "כמה הקלטות בבת אחת" בבית, ואחר כך חוזרים לכאן.</p>}
        {voices.length>0&&<table><thead><tr><th>מתי</th><th>שולח</th><th>קובץ</th><th>העבודה (התמליל)</th></tr></thead><tbody>
          {voices.map(v=>(<tr key={v.i}>
            <td className="cnt">{v.date.split('-').reverse().join('.')} {v.time}</td><td>{v.sender}</td>
            <td className="cnt">{v.file||'(הקלטה בלי קובץ)'}</td>
            <td><select value={manual[v.i]!==undefined?manual[v.i]:(matched.get(v.i)||'')} onChange={e=>setManual(m=>({...m,[v.i]:e.target.value}))}>
              <option value="">{matched.has(v.i)?'בלי תמליל':'לא נמצא תמליל'}</option>
              {works.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></td></tr>))}
        </tbody></table>}
        {miss.length>0&&<p className="hint">{miss.length} הקלטות בלי תמליל. הן יופיעו בקובץ כ"[הקלטה קולית ללא תמליל]".</p>}
        <div className="fields">
          <div><label>כותרת המסמך</label><input value={title} onChange={e=>setTitle(e.target.value)}/></div>
          <div><label>דף ייצוא</label><select value={tpl} onChange={e=>setTpl(e.target.value)}><option value="">ברירת המחדל</option><option value="plain">עיצוב פשוט</option>
            {tpls.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        </div>
        <div className="row">
          <label><input type="checkbox" checked={dates} onChange={e=>setDates(e.target.checked)}/> כותרת יום בכל החלפת יום</label>
          <label><input type="checkbox" checked={sys} onChange={e=>setSys(e.target.checked)}/> הודעות מערכת (הצטרפות, הצפנה)</label>
        </div>
        <div className="row"><button className="btn btn-run" disabled={busy} onClick={doExport}>{busy?'מייצאת...':'ייצוא ל-Word'}</button></div>
      </>}
      {msg&&<p className={/נכשל|לא /.test(msg)?'err':'hint'}>{msg}</p>}
    </div></div>
  );
}
