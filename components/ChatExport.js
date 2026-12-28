'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import JSZip from 'jszip';
import {listWorks,getWork,createWork} from '../lib/db.js';
import {listTemplates,templateIdFor} from '../lib/templates.js';
import {readParas,withCodes,fmtTime} from '../lib/doc.js';
import {exportWord} from '../lib/export.js';
import {baseName} from '../lib/folders.js';
import {canPick,saveHandle,mb} from '../lib/audio.js';
import {parseChat,voiceMessages,matchWorks,fileKey,isAudioName} from '../lib/whatsappChat.js';
import {chatRows,chatBodyXml,splitParts,partName,assignMedia,vcardLine,IMG_EXT,CHAT_TITLE} from '../lib/chatDoc.js';
import {seedHtml,transcriptsFromParas} from '../lib/chatSeed.js';
import {joinAudio} from '../lib/chatAudio.js';
import {triggerDL} from '../lib/files.js';

const nameOf=fn=>baseName(fn).replace(/^(?:WhatsApp Chat(?: with| -)?\s*|צ'אט WhatsApp עם\s*|שיחת WhatsApp עם\s*)/i,'').trim();

// תמונה קטנה יותר ל-Word: עד 900 פיקסלים ברוחב, JPEG
async function shrink(blob){
  const bmp=await createImageBitmap(blob);
  const k=Math.min(1,900/bmp.width);const w=Math.max(1,Math.round(bmp.width*k)),h=Math.max(1,Math.round(bmp.height*k));
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').drawImage(bmp,0,0,w,h);
  const out=await new Promise(r=>cv.toBlob(r,'image/jpeg',0.82));
  return {data:new Uint8Array(await out.arrayBuffer()),ext:'jpg',w,h};
}

/* צ'אט וואטסאפ מלא. שני שלבים:
   1. תמלול ברצף: כל ההקלטות הקוליות (מתוך ה-ZIP או קבצים שנבחרו) מחוברות לקובץ שמע אחד ולעבודה אחת, עם סימון לפני כל הקלטה.
   2. ייצוא: Word בפורמט הצ'אט (טבלה: תאריך, שעה, דובר, תוכן, שם קובץ שמע) עם התמלולים במקום ההקלטות. */
export default function ChatExport({settings,active,onCreated}){
  const [chat,setChat]=useState(null);       // {name,messages,zip}
  const [cname,setCname]=useState('');
  const [picked,setPicked]=useState([]);     // קבצי שמע שנבחרו (בלי ZIP)
  const [works,setWorks]=useState([]);
  const [chatTr,setChatTr]=useState(new Map());   // fileKey -> {paras,dur} מעבודות התמלול הרציף
  const [manual,setManual]=useState({});
  const [tpls,setTpls]=useState([]);
  const [tpl,setTpl]=useState('');
  const [per,setPer]=useState(400);
  const [people,setPeople]=useState('');
  const [sys,setSys]=useState(false);
  const [busy,setBusy]=useState(false);
  const [prog,setProg]=useState('');
  const [msg,setMsg]=useState('');
  const refresh=()=>listWorks().then(setWorks).catch(e=>setMsg(e.message));
  useEffect(()=>{if(active){refresh();listTemplates().then(setTpls).catch(()=>{});}},[active]);
  useEffect(()=>{setTpl(templateIdFor(settings,null)||'');},[settings]);

  async function pick(e){
    const f=e.target.files[0];e.target.value='';if(!f)return;
    setMsg('');setManual({});
    try{
      let text,zip=null;
      if(/\.zip$/i.test(f.name)){
        zip=await JSZip.loadAsync(await f.arrayBuffer());
        const names=Object.keys(zip.files).filter(n=>!zip.files[n].dir);
        const txt=names.find(n=>/(^|\/)_chat\.txt$/i.test(n))||names.find(n=>/\.txt$/i.test(n));
        if(!txt)throw new Error('לא נמצא קובץ צ\'אט (txt) בתוך ה-ZIP');
        text=await zip.file(txt).async('string');
      }else text=await f.text();
      const {messages}=parseChat(text);
      if(!messages.length)throw new Error('לא זוהו הודעות. צריך קובץ צ\'אט שיוצא מוואטסאפ (ייצוא צ\'אט).');
      setChat({messages,zip});setCname(nameOf(f.name)||'');
      setPeople([...new Set(messages.filter(m=>!m.system&&m.sender).map(m=>m.sender))].join(', '));
    }catch(er){setMsg(er.message);}
  }

  // מקורות הקבצים: מה שבתוך ה-ZIP וקבצים שנבחרו ידנית. מפתח לפי שם הקובץ
  const sources=useMemo(()=>{
    const m=new Map();
    if(chat&&chat.zip)for(const n of Object.keys(chat.zip.files)){
      const en=chat.zip.files[n];if(en.dir)continue;
      const base=n.replace(/^.*\//,'');m.set(fileKey(base),{name:base,getBlob:()=>en.async('blob')});
    }
    picked.forEach(f=>m.set(fileKey(f.name),{name:f.name,getBlob:async()=>f}));
    return m;
  },[chat,picked]);
  const voices=useMemo(()=>chat?voiceMessages(chat.messages):[],[chat]);
  const notes=useMemo(()=>voices.filter(v=>v.file&&isAudioName(v.file)&&sources.has(fileKey(v.file))).map((v,k)=>({n:k+1,msg:v})),[voices,sources]);
  const noAudio=voices.filter(v=>!(v.file&&sources.has(fileKey(v.file)))).length;

  // תמלולים מעבודות הרצף שכבר נוצרו לצ'אט הזה
  useEffect(()=>{
    if(!chat)return;
    const keys=new Set(voices.filter(v=>v.file).map(v=>fileKey(v.file)));
    const cw=works.filter(w=>w.meta&&w.meta.chat&&w.meta.chat.notes&&w.meta.chat.notes.some(n=>keys.has(fileKey(n.file))));
    let dead=false;
    (async()=>{
      const out=new Map();
      for(const w of cw){   // הרשימה מהחדש לישן: מה שנמצא קודם גובר
        try{
          const full=await getWork(w.id);const d=document.createElement('div');d.innerHTML=full.html||'';
          const tr=transcriptsFromParas(readParas(d),w.meta.chat.notes);
          for(const [k,v] of tr)if(!out.has(k))out.set(k,v);
        }catch(e){}
      }
      if(!dead)setChatTr(out);
    })();
    return()=>{dead=true;};
  },[chat,works,voices]);

  const singles=useMemo(()=>chat?matchWorks(chat.messages,works.filter(w=>!(w.meta&&w.meta.chat)),manual):new Map(),[chat,works,manual]);
  const has=v=>(v.file&&chatTr.has(fileKey(v.file)))||singles.has(v.i)||false;
  const miss=voices.filter(v=>!has(v)&&!manual[v.i]);

  async function prepare(){
    if(busy||!notes.length)return;setBusy(true);setMsg('');setProg('מתחילה...');
    try{
      let dir=null;
      if(canPick()){try{dir=await window.showDirectoryPicker({mode:'readwrite'});}catch(e){if(e.name==='AbortError'){setBusy(false);setProg('');return;}}}
      const {groups,failed}=await joinAudio(notes.map(({n,msg:v})=>({n,name:v.file,getBlob:sources.get(fileKey(v.file)).getBlob})),{onProgress:(i,t,nm)=>setProg(`מחברת את ההקלטות: ${i+1} מתוך ${t} (${nm})`)});
      if(!groups.length)throw new Error('לא הצלחתי לפענח אף הקלטה. הפענוח עובד ב-Chrome וב-Edge.');
      const byN=new Map(notes.map(x=>[x.n,x.msg]));
      let first=null;
      for(let g=0;g<groups.length;g++){
        const grp=groups[g];
        const nts=grp.items.map(it=>{const v=byN.get(it.n);return {n:it.n,file:v.file,sender:v.sender,date:v.date,time:v.time,start:it.start,dur:it.dur};});
        const speakers=withCodes([...new Set(nts.map(x=>x.sender))].map(name=>({name,gender:''})));
        const wavName=`צאט ${cname||'וואטסאפ'}${groups.length>1?' - חלק '+(g+1):''}.wav`;
        let handle=null;
        if(dir){handle=await dir.getFileHandle(wavName,{create:true});const w=await handle.createWritable();await w.write(grp.blob);await w.close();}
        else triggerDL(grp.blob,wavName);
        const file=handle?await handle.getFile():new File([grp.blob],wavName,{type:'audio/wav'});
        const d0=nts[0].date;
        const w=await createWork({name:`צ'אט ${cname}${groups.length>1?' - חלק '+(g+1):''}`,raw:'',baseline:'',html:seedHtml(nts,speakers),speakers,
          meta:{recDate:d0,fDate:d0.split('-').reverse().join('.'),fYear:d0.slice(0,4),fName:baseName(wavName),fLen:fmtTime(grp.total,true),audioName:wavName,audioSize:grp.blob.size,duration:grp.total,
            client:[],scratch:true,docTitle:'תמליל הודעות קוליות',chat:{name:cname,notes:nts}}});
        if(handle)await saveHandle(w.id,handle);
        if(!first)first={w,file};
      }
      await refresh();
      setMsg((failed.length?`${failed.length} הקלטות לא נפענחו ולא נכנסו: ${failed.map(f=>f.name).join(', ')}. `:'')+(dir?'':'קובץ השמע ירד למחשב. כדי לתמלל, פותחים אותו במסך העבודה. ')+`נוצרו ${groups.length} עבודות.`);
      if(first&&onCreated)onCreated(first.w,first.file);
    }catch(er){setMsg('ההכנה נכשלה: '+er.message);}
    setBusy(false);setProg('');
  }

  async function doExport(){
    if(busy||!chat)return;setBusy(true);setMsg('');setProg('מכינה את הקובץ...');
    try{
      // תמלולים: ידני גובר, אחר כך עבודה רציפה, אחר כך עבודה נפרדת לפי שם קובץ
      const byIndex=new Map();
      for(const v of voices){
        const id=manual[v.i]!==undefined?manual[v.i]:(chatTr.has(v.file&&fileKey(v.file))?'':singles.get(v.i));
        if(!id)continue;
        const w=await getWork(id);const d=document.createElement('div');d.innerHTML=w.html||'';
        byIndex.set(v.i,{paras:readParas(d).filter(p=>p.text.trim()),dur:w.meta&&w.meta.duration});
      }
      // קבצים: תמונות (מוקטנות) ואנשי קשר, מתוך ה-ZIP
      const files=new Map();
      for(const m of chat.messages){
        if(!m.file||m.audio)continue;const k=fileKey(m.file),src=sources.get(k);if(!src||files.has(k))continue;
        try{
          if(IMG_EXT.test(m.file)){setProg('מכינה תמונה: '+m.file);files.set(k,{img:await shrink(await src.getBlob())});}
          else if(/\.vcf$/i.test(m.file))files.set(k,{text:vcardLine(await (await src.getBlob()).text())});
        }catch(e){}
      }
      const {rows,missing}=chatRows(chat.messages,chatTr,files,{system:sys,byIndex});
      const parts=splitParts(rows,+per||0);
      const base=`צ'אט WhatsApp עם ${cname}`;
      const outFiles=[];
      for(let i=0;i<parts.length;i++){
        setProg(`בונה קובץ ${i+1} מתוך ${parts.length}`);
        const media=assignMedia(parts[i]);
        const r=await exportWord({settings,paras:[],templateId:tpl||null,info:{returnData:true,fName:base,fDate:'',order:'',workName:cname,vars:{},fullNames:{},kind:'conv',genders:{},
          chatBody:chatBodyXml(parts[i],{fileName:base,participants:people,title:CHAT_TITLE},i+1,parts.length),media}});
        outFiles.push({name:partName(`צאט WhatsApp עם ${cname}`,i+1,parts.length)+'.docx',data:r.data,warn:r.warn});
      }
      if(outFiles.length===1)triggerDL(new Blob([outFiles[0].data],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),outFiles[0].name);
      else{const z=new JSZip();outFiles.forEach(f=>z.file(f.name,f.data));triggerDL(await z.generateAsync({type:'blob'}),`צאט WhatsApp עם ${cname}.zip`);}
      const warn=outFiles.find(f=>f.warn);
      setMsg((warn?warn.warn+' ':'')+(outFiles.length>1?`${outFiles.length} קבצי Word ירדו בקובץ ZIP אחד.`:'הקובץ ירד.')+(missing.length?` ${missing.length} הקלטות יצאו בלי תמליל ומסומנות בקובץ.`:''));
    }catch(er){setMsg('הייצוא נכשל: '+er.message);}
    setBusy(false);setProg('');
  }

  return (
    <div className="wrap one"><div className="card">
      <h2>צ'אט וואטסאפ מלא</h2>
      <p className="hint">בוואטסאפ: ייצוא צ'אט ← עם מדיה (ZIP). מעלים כאן את ה-ZIP, מתמללים את כל ההקלטות ברצף בעבודה אחת, ומייצאים ל-Word את הצ'אט כולו, עם התמלול במקום כל הקלטה.</p>
      <div className="row"><label className="btn btn-primary">בחירת ה-ZIP (או TXT)<input type="file" accept=".txt,.zip" hidden onChange={pick}/></label>
        {chat&&<span className="cnt">{chat.messages.length} הודעות, {voices.length} הקלטות קוליות</span>}</div>
      {chat&&<>
        <div className="fields"><div><label>שם הצ'אט (שם הקובץ בכותרת)</label><input value={cname} onChange={e=>setCname(e.target.value)}/></div></div>
        <h3>1. תמלול ברצף</h3>
        <p className="hint">{notes.length} הקלטות נמצאו{noAudio?`, ל-${noAudio} אין קובץ שמע`:''}. {notes.length?'הן יתחברו לקובץ שמע אחד ולעבודה אחת: לפני כל הקלטה יש שורת סימון ושם השולח, ומתמללים מלמעלה למטה. בלי לפתוח קובץ כל פעם.':''}</p>
        {chat.zip===null&&<div className="row"><label className="btn btn-ghost">בחירת קבצי השמע מהתיקייה<input type="file" multiple accept="audio/*,.opus" hidden onChange={e=>{setPicked([...e.target.files]);e.target.value='';}}/></label>{picked.length>0&&<span className="cnt">{picked.length} קבצים</span>}</div>}
        <div className="row"><button className="btn btn-run" disabled={busy||!notes.length} onClick={prepare}>יצירת עבודת תמלול רציפה</button>
          <span className="cnt">{canPick()?'תתבקשי לבחור תיקייה לשמירת קובץ השמע המחובר':'קובץ השמע המחובר יורד למחשב'}</span></div>
        <h3>2. ייצוא ל-Word</h3>
        {voices.length>0&&<table><thead><tr><th>מתי</th><th>שולח</th><th>קובץ</th><th>התמלול</th></tr></thead><tbody>
          {voices.map(v=>(<tr key={v.i}>
            <td className="cnt">{v.date.split('-').reverse().join('.')} {v.time}</td><td>{v.sender}</td><td className="cnt">{v.file||'(הקלטה בלי קובץ)'}</td>
            <td>{v.file&&chatTr.has(fileKey(v.file))&&manual[v.i]===undefined?'✓ מהעבודה הרציפה':
              <select value={manual[v.i]!==undefined?manual[v.i]:(singles.get(v.i)||'')} onChange={e=>setManual(m=>({...m,[v.i]:e.target.value}))}>
                <option value="">לא נמצא תמליל</option>{works.filter(w=>!(w.meta&&w.meta.chat)).map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>}</td></tr>))}
        </tbody></table>}
        {miss.length>0&&<p className="hint">{miss.length} הקלטות בלי תמליל. הן יופיעו בקובץ כ"[הקלטה קולית ללא תמליל]".</p>}
        <div className="fields">
          <div><label>משתתפים (בכותרת)</label><input value={people} onChange={e=>setPeople(e.target.value)}/></div>
          <div><label>הודעות בכל קובץ (0 = קובץ אחד)</label><input type="number" min="0" value={per} onChange={e=>setPer(e.target.value)}/></div>
          <div><label>דף ייצוא</label><select value={tpl} onChange={e=>setTpl(e.target.value)}><option value="">ברירת המחדל</option><option value="plain">עיצוב פשוט</option>
            {tpls.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        </div>
        <div className="row"><label><input type="checkbox" checked={sys} onChange={e=>setSys(e.target.checked)}/> לכלול הודעות מערכת (הצפנה, הצטרפות)</label></div>
        <p className="hint">תמונות ואנשי קשר (vcf) נכנסים לטבלה מתוך ה-ZIP. קבצי PDF ושאר הקבצים מופיעים בשמם בלבד.</p>
        <div className="row"><button className="btn btn-run" disabled={busy} onClick={doExport}>{busy?'עובדת...':'ייצוא ל-Word'}</button><button className="btn btn-ghost" disabled={busy} onClick={refresh}>רענון תמלולים</button></div>
      </>}
      {prog&&<p className="hint">{prog}</p>}
      {msg&&<p className={/נכשל|לא /.test(msg)?'err':'hint'}>{msg}</p>}
    </div></div>
  );
}
