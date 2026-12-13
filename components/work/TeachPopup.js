'use client';
// "ללמד את המערכת" מתוך מסך העבודה (Ctrl+5, או הכפתור בצד): מסמנים מילה או צירוף, ואז
//  • "צריך להיות ..." : כלל קבוע (תמיד, או רק כשלפניה/אחריה מילה מסוימת). מתקן מיד בכל התמליל הפתוח ובכל עבודה חדשה
//  • "המילה תקינה": לא מסמנים ולא מתקנים אותה יותר (גם Claude בבדיקת הכתיב לא נוגע בה)
import {useRef,useState} from 'react';
import {addRules,updateRule} from '../../lib/db.js';
import {tokens,ctxMatch,ctxLabel} from '../../lib/learn.js';
import {textNodes} from '../../lib/applyRules.js';
import {addOkWords,isWord} from '../../lib/hebDict.js';
import {captureView,restoreView} from './dom.js';

// הטקסט שלפני/אחרי צומת בפסקה שלו
function textBeforeNode(n){const p=n.closest('p');const r=document.createRange();r.setStart(p,0);r.setEndBefore(n);return r.toString();}
function textAfterNode(n){const p=n.closest('p');const r=document.createRange();r.setStartAfter(n);r.setEnd(p,p.childNodes.length);return r.toString();}
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const W='א-תA-Za-z0-9';
// הטקסט המסומן, או המילה שהסמן עומד בה
function pickText(ed){
  const sel=getSelection();if(!sel.rangeCount)return {text:'',prev:'',next:'',prevs:[],nexts:[]};
  const r=sel.getRangeAt(0);if(!ed.contains(r.startContainer))return {text:'',prev:'',next:'',prevs:[],nexts:[]};
  let text=sel.toString().trim();
  const n=r.startContainer;
  const full=n.nodeType===3?n.data:'';
  let a=r.startOffset,b=r.collapsed?r.startOffset:(n===r.endContainer?r.endOffset:full.length);
  if(!text&&n.nodeType===3){
    while(a>0&&new RegExp('['+W+'"\'״׳]').test(full[a-1]))a--;
    while(b<full.length&&new RegExp('['+W+'"\'״׳]').test(full[b]))b++;
    text=full.slice(a,b);
  }
  const bt=tokens(full.slice(0,a)),at=tokens(full.slice(b));
  const prev=bt.slice(-1)[0]||'',next=at[0]||'';
  return {text:text.replace(/^[,.;:!?"'()]+|[,.;:!?"'()]+$/g,''),prev,next,prevs:bt.slice(-4),nexts:at.slice(0,4)};
}

export function useTeachPopup({ed,rules,settings,setSettings,refreshRules,setMsg,dirty,recount,onUndoPoint,pageRef,onDone}){
  const [open,setOpen]=useState(false);
  const [w,setW]=useState('');const [to,setTo]=useState('');const [scope,setScope]=useState('all');
  const [pn,setPn]=useState({prev:'',next:'',prevs:[],nexts:[]});const [bef,setBef]=useState('');const [aft,setAft]=useState('');const [err,setErr]=useState('');
  const toRef=useRef(null),range=useRef(null),view=useRef(null);
  function start(){
    const sel=getSelection();range.current=sel.rangeCount?sel.getRangeAt(0).cloneRange():null;
    view.current=captureView(ed.current,pageRef&&pageRef.current);
    const p=pickText(ed.current);setW(p.text);setTo(p.text);setPn(p);
    // תנאי הקשר ניתנים לעריכה: מילה לפני ומילה אחרי (אפשר כמה מילים, או להשאיר ריק)
    setBef(p.prevs.slice(-1).join(' '));setAft(p.nexts.slice(0,1).join(' '));
    // מילה תקינה בעברית (עוגנים, גנים): ברירת המחדל היא רק בהקשר הזה. מילה שלא קיימת (מועץ): תמיד
    setScope(p.text&&isWord(p.text)===true?(p.prevs.length?'b':p.nexts.length?'a':'all'):'all');setErr('');setOpen(true);
    setTimeout(()=>{if(toRef.current){toRef.current.focus();toRef.current.select();}},0);
  }
  // סוגרים בלי לקפוץ לתחילת התמליל: הגלילה והסמן חוזרים למקום, וההקלטה מתיישרת למקום התיקון
  function close(changed){
    setOpen(false);
    restoreView(ed.current,pageRef&&pageRef.current,view.current);
    if(changed&&onDone)onDone();
  }
  // מתקן בכל התמליל הפתוח. מחזיר כמה מקומות
  // המפתח לפי מה שכתוב בשדות: לפני ואחרי (שניהם = שני הצדדים). ריק = בכל מקום
  const ctxKey=(scope)=>{
    if(scope==='all')return '';
    const b=tokens(bef).join(' '),a=tokens(aft).join(' ');
    return b&&a?'c:'+b+'|'+a:b?'b:'+b:a?'a:'+a:'';
  };
  function applyHere(wrong,right,key){
    const re=new RegExp('(?<!['+W+'])'+esc(wrong)+'(?!['+W+'])','g');let n=0;
    ed.current.querySelectorAll('p').forEach(p=>{
      // סימון "חשוד" על אותה מילה יורד, כדי שאפשר יהיה לתקן
      p.querySelectorAll('mark.lrn-f').forEach(m=>{if(m.textContent.trim()===wrong)m.replaceWith(document.createTextNode(m.textContent));});
      p.normalize();
      textNodes(p).forEach(node=>{
        const s=node.data;let m,last=0;const frag=document.createDocumentFragment();let any=false;
        re.lastIndex=0;
        while((m=re.exec(s))){
          if(key&&!ctxMatch(key,tokens(s.slice(0,m.index)).slice(-5),tokens(s.slice(m.index+m[0].length)).slice(0,5)))continue;
          frag.appendChild(document.createTextNode(s.slice(last,m.index)));
          const mk=document.createElement('mark');mk.className='spf';mk.textContent=right;frag.appendChild(mk);
          last=m.index+m[0].length;any=true;n++;
        }
        if(!any)return;
        frag.appendChild(document.createTextNode(s.slice(last)));node.parentNode.replaceChild(frag,node);
      });
    });
    return n;
  }
  async function teachFix(){
    const wrong=w.trim(),right=to.trim();
    if(!wrong||!right||wrong===right){setErr('צריך לכתוב מה המילה צריכה להיות.');return;}
    setErr('');
    try{
      const key=ctxKey(scope);
      if(scope!=='all'&&!key)throw new Error('כדי ללמוד לפי הקשר צריך לכתוב מילה לפני או מילה אחרי. אחרת בחרי "תמיד".');
      if(!key){
        const ex=rules.find(r=>r.source==='manual'&&r.wrong===wrong);
        if(ex)await updateRule(ex.id,{right,mode:'always',word:true});
        else await addRules([{wrong,right,word:true,source:'manual',mode:'always'}]);
      }else{
        const wr=tokens(wrong).join(' ');
        const ctx={[key]:{fixed:0,kept:0,mode:'always'}};
        const ex=rules.find(r=>r.wrong===wr&&r.right===right&&r.source!=='manual');
        if(ex)await updateRule(ex.id,{contexts:{...(ex.contexts||{}),...ctx}});
        else await addRules([{wrong:wr,right,source:'context',mode:'learn',contexts:ctx}]);
      }
      // כללים שנלמדו בעבר ומתקנים את המילה הזאת למשהו אחר: לא בתוקף יותר (רק בכלל "תמיד")
      if(!key)for(const r of rules.filter(r=>r.source!=='manual'&&r.wrong===wrong&&r.right!==right&&r.mode!=='off'))await updateRule(r.id,{mode:'off'});
      onUndoPoint&&onUndoPoint();
      const n=applyHere(wrong,right,key);
      refreshRules&&refreshRules();recount&&recount();dirty&&dirty();
      close(true);
      setMsg(`למדתי: "${wrong}" ← "${right}"${key?' ('+ctxLabel(key)+')':''}. תוקן ב-${n} מקומות בתמליל, ומעכשיו גם בכל עבודה חדשה${key?'. במקומות אחרים המילה לא תשתנה':''}.`);
    }catch(e){setErr('לא הצלחתי לשמור: '+e.message);}
  }
  async function teachOk(){
    const word=w.trim();if(!word)return;
    try{
      const key=ctxKey(scope);
      if(scope!=='all'&&!key)throw new Error('כדי ללמוד לפי הקשר צריך לכתוב מילה לפני או מילה אחרי. אחרת בחרי "תמיד".');
      let n=0;
      if(!key){
        const ok=[...new Set([...(settings.okWords||[]),word])];
        setSettings({okWords:ok});addOkWords([word]);
        for(const r of rules.filter(r=>r.source!=='manual'&&r.wrong===word&&r.mode!=='off'))await updateRule(r.id,{mode:'off'});
        ed.current.querySelectorAll('mark.lrn-f,mark.lrn-a').forEach(m=>{
          if(m.classList.contains('lrn-f')&&m.textContent.trim()===word){m.replaceWith(document.createTextNode(m.textContent));n++;}
        });
      }else{
        // תקינה רק בהקשר הזה: במקומות אחרים התיקון הקיים נשאר, אבל לא אוטומטי, רק הצעה (סימון)
        setSettings({okCtx:[...(settings.okCtx||[]).filter(x=>!(x.w===word&&x.k===key)),{w:word,k:key}]});
        for(const r of rules.filter(r=>r.source==='manual'&&r.wrong===word&&r.right!==word&&r.mode==='always'))
          await updateRule(r.id,{source:'edit',mode:'learn',fixed:Math.max(r.fixed||0,2)});
        ed.current.querySelectorAll('mark.lrn-f').forEach(m=>{
          if(m.textContent.trim()!==word)return;
          // הסימון הזה בהקשר שנלמד? מורידים אותו
          const pre=tokens(textBeforeNode(m)).slice(-5),post=tokens(textAfterNode(m)).slice(0,5);
          if(ctxMatch(key,pre,post)){m.replaceWith(document.createTextNode(m.textContent));n++;}
        });
      }
      ed.current.normalize();refreshRules&&refreshRules();recount&&recount();dirty&&dirty();
      close(true);setMsg(key?`"${word}" תקינה ${ctxLabel(key)}. במקומות אחרים המערכת תציע תיקון (סימון) ולא תחליף לבד${n?`. ירדו ${n} סימונים`:''}.`:`"${word}" תקינה: לא תסומן ולא תתוקן יותר${n?`. ירדו ${n} סימונים`:''}.`);
    }catch(e){setErr('לא הצלחתי לשמור: '+e.message);}
  }
  const el=(open&&<div className="ws-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="ws-modal small"><h3>ללמד את המערכת</h3>
      <label className="tip" style={{display:'block'}}>המילה כמו שהיא בתמליל</label>
      <input className="search" style={{width:'100%',marginBottom:6}} value={w} onChange={e=>setW(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')close();}}/>
      <label className="tip" style={{display:'block'}}>צריך להיות</label>
      <input ref={toRef} className="search" style={{width:'100%'}} value={to} onChange={e=>setTo(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();teachFix();}if(e.key==='Escape')close();}}/>
      <div className="tip" style={{marginTop:6}}>
        <label><input type="radio" checked={scope==='all'} onChange={()=>setScope('all')}/> תמיד</label>
        <label style={{display:'block'}}><input type="radio" checked={scope!=='all'} onChange={()=>setScope(bef&&aft?'ctx':bef?'b':aft?'a':'a')}/> רק בהקשר: כשיש מילה לפני ו/או אחרי (התיקון רק על המילה שכתבת למעלה, לא על כל הצירוף)</label>
        {scope!=='all'&&<div style={{display:'flex',gap:6,marginTop:4,alignItems:'center'}}>
          <span>לפני:</span><input className="search" style={{flex:1}} placeholder="ריק = לא משנה" value={bef} onChange={e=>{const v=e.target.value;setBef(v);setScope(v.trim()&&aft.trim()?'ctx':v.trim()?'b':'a');}}/>
          <span>אחרי:</span><input className="search" style={{flex:1}} placeholder="ריק = לא משנה" value={aft} onChange={e=>{const v=e.target.value;setAft(v);setScope(bef.trim()&&v.trim()?'ctx':v.trim()?'a':'b');}}/>
        </div>}
        {scope!=='all'&&<small>למשל: המילה "{w||'___'}" ← "{to||'___'}", כשאחריה "{aft||'___'}". אם מלאות שתי המילים, שתיהן חייבות להתאים.</small>}
      </div>
      <div className="row" style={{marginTop:8}}>
        <button className="btn btn-primary btn-sm" onClick={teachFix}>ללמד ולתקן בכל התמליל</button>
        <button className="btn btn-ok btn-sm" onClick={teachOk} title="לא לסמן ולא לתקן את המילה הזאת. עם 'רק בהקשר הזה': תקינה רק כאן, ובמקומות אחרים התיקון הקיים נשאר כהצעה">✓ המילה תקינה{scope==='all'?'':' (בהקשר)'}</button>
      </div>
      {err&&<p className="err">{err}</p>}
      <p className="tip">Enter מלמד, Esc סוגר. כל מה שלימדת מופיע בעמוד "הזיכרון", ושם אפשר לשנות או למחוק.</p>
    </div></div>);
  return {start,el};
}
