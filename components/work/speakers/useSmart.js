'use client';
// זיהוי דוברים חכם וזיהוי מחדש (Claude): החלת התוצאה על התמליל, כפתור "זהה מחדש", ניקוי סימוני "לבדיקה", שמירת המשתתפים.
// הועבר מ-WorkScreen.js בלי שינוי התנהגות. הקריאה לשרת ב-lib/smartSpeakers.js, חלון ההגדרות ב-components/work/SmartRedo.js.
import {useState} from 'react';
import {colorOf,codeFor} from '../../../lib/speakers.js';
import {folderOf,folderLabel} from '../../../lib/folders.js';
import {spOf,setSpeakerOn,isVerified,bodyText} from '../dom.js';
import {defaultPeople,peopleForApply,manualPins,tnameOf} from '../SmartRedo.js';
import {runSmartLines} from '../../../lib/smartSpeakers.js';
import {habitsForPrompt} from '../../../lib/speakerLearn.js';
import {fixesForPrompt} from '../../../lib/speakerFixes.js';
import {buildSnap} from '../../../lib/spSnap.js';
import {spParas as spParasOf,smartLines as smartLinesOf} from './lines.js';

export function useSmart({ed,spRef,setSpeakers,snapSp,recount,dirty,setMsg,flush,settings,setSettings,work,kind,onSave}){
  const spParas=()=>spParasOf(ed);
  function applySmart(assign,people){
    snapSp('זיהוי דוברים חכם');
    const ps=spParas();
    const list=spRef.current.map(x=>({...x}));const used=new Set(list.map(x=>x.code));
    const spFor=pp=>{
      let o=list.find(x=>x.name===pp.tname);
      if(!o){o={name:pp.tname,gender:pp.gender||'',...(pp.fullText?{full:pp.fullText}:{}),color:colorOf(list.length)};o.code=codeFor(o,used);used.add(o.code);list.push(o);}
      else if(!o.gender&&pp.gender)o.gender=pp.gender;
      return o;
    };
    let n=0,chk=0;
    assign.forEach((a,k)=>{
      const p=ps[k];if(!p)return;
      if(isVerified(p))return;   // דובר מאומת גובר על כל החלטה של המערכת
      p.removeAttribute('data-spchk');p.removeAttribute('title');
      if(a.p>=0){const o=spFor(people[a.p]);if(o.name!==a.from)n++;setSpeakerOn(p,o,!!a.mine);}
      if(!a.mine)p.removeAttribute('data-spman');
      if((a.p>=0&&!a.sure)||a.mixed){p.dataset.spchk=((a.mixed?'נראה שמדברים כאן שניים. ':'')+(a.why||'לא בטוח')).trim();p.title='לבדיקה: '+p.dataset.spchk;chk++;}
    });
    // דוברים כלליים מהתוכנה (Speaker 1) שכבר לא נשארה להם אף פסקה יוצאים מהרשימה
    const inUse=new Set(ps.map(p=>spOf(p)&&spOf(p).textContent.replace(/:\s*$/,'')));
    const keep=list.filter(x=>inUse.has(x.name)||!/^(?:speaker|דובר|דוברת)\s*\d*$/i.test(x.name));
    spRef.current=keep;setSpeakers(keep);recount();dirty();
    // תמונת מצב של מה שהזיהוי שייך, למדידת דיוק וללמידה מתיקונים (גם אם העבודה לא תסתיים)
    try{const snap=buildSnap(ps.map(p=>({name:spOf(p).textContent.replace(/:\s*$/,''),text:bodyText(p),fixed:!!p.dataset.spman||isVerified(p)})));
      if(snap.a.length)onSave({meta:{...(work.meta||{}),spSnap:snap}}).catch(()=>{});}catch(e){}
    setMsg(`זיהוי הדוברים הוחל: ${n} פסקאות קיבלו דובר אחר, ${assign.filter(a=>a.p<0).length} נשארו בלי זיהוי כי אין ראיה בטקסט${chk?`, ${chk} מסומנות בפס צהוב לבדיקה`:''}. אפשר לבטל בכרטיס הדוברים.`);
  }
  /* כפתור אחד: מריץ את הזיהוי מחדש על כל התמליל, כשהתיקונים הידניים (דובר שנבחר ידנית בפסקה) קבועים ומשמשים עוגן */
  const [quickBusy,setQuickBusy]=useState('');
  async function quickRedo(){
    flush();
    const fo=folderOf(settings,work);const meeting=kind==='meeting';
    const named=defaultPeople(work,fo,spRef.current,meeting).filter(p=>p.name.trim());
    if(named.length<2){setMsg('צריך לפחות שני דוברים עם שם. אפשר לפתוח "זיהוי דוברים מחדש" ולמלא משתתפים.');return;}
    const useRole=!!(fo&&fo.roleLabels);
    const lines=smartLinesOf(ed);
    const {pins,unmatched}=manualPins(lines,named,useRole,meeting);
    if(!Object.keys(pins).length){setMsg('עוד לא תיקנת דובר ידנית בפסקה, אז אין על מה להישען. מתקנים דובר (אות ו-Tab, F9 או בחירה בעכבר) ואז לוחצים שוב.');return;}
    setQuickBusy('מזהה מחדש...');
    try{
      const ctx={type:(work.meta&&work.meta.ctx&&work.meta.ctx.type)||(fo&&fo.ctxType)||'',notes:(work.meta&&work.meta.ctx&&work.meta.ctx.notes)||''};
      const habits=fo&&fo.habits?habitsForPrompt(fo.habits,named.map(p=>p.name.trim())):[];
      const r=await runSmartLines({pins,lines,client:named.map(p=>({...p,label:tnameOf(p,useRole,meeting)!==p.name?tnameOf(p,useRole,meeting):''})),ctx,sheet:null,habits,fixes:fixesForPrompt(settings.spFixes,named.map(p=>p.name.trim())),folder:folderLabel(fo),
        onStep:(d,t)=>setQuickBusy(t>1?`מזהה... חלק ${Math.min(d+1,t)} מתוך ${t}`:'מזהה...')});
      applySmart(r.assign,peopleForApply(r,named,useRole,meeting));
      if(unmatched.length)setMsg(m=>m+' שים לב: תיקונים ל-'+unmatched.join(', ')+' לא נחשבו, כי השם לא ברשימת המשתתפים.');
    }catch(x){setMsg('הזיהוי מחדש נכשל: '+x.message+(/ANTHROPIC|key|מפתח/i.test(x.message)?'':' (אם זה חוזר, בודקים שהמפתח של Claude מוגדר בשרת)'));}
    setQuickBusy('');
  }
  function clearSpChecks(){ed.current.querySelectorAll('p[data-spchk]').forEach(p=>{p.removeAttribute('data-spchk');p.removeAttribute('title');});dirty();}
  function saveSmartPeople(named,ctx,useRole){
    onSave({meta:{...(work.meta||{}),client:named,ctx:ctx.type||ctx.notes?ctx:undefined}}).catch(()=>{});
    const f=folderOf(settings,work);
    if(f&&setSettings)setSettings({folders:(settings.folders||[]).map(x=>x.id===f.id?{...x,roleLabels:useRole||undefined,...(ctx.type?{ctxType:ctx.type}:{})}:x)});
  }
  return {applySmart,quickBusy,quickRedo,clearSpChecks,saveSmartPeople};
}
