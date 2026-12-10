'use client';
// "ללמד את המערכת" מתוך מסך העבודה (Ctrl+5, או הכפתור בצד): מסמנים מילה או צירוף, ואז
//  • "צריך להיות ..." : כלל קבוע (תמיד, או רק כשלפניה/אחריה מילה מסוימת). מתקן מיד בכל התמליל הפתוח ובכל עבודה חדשה
//  • "המילה תקינה": לא מסמנים ולא מתקנים אותה יותר (גם Claude בבדיקת הכתיב לא נוגע בה)
import {useRef,useState} from 'react';
import {addRules,updateRule} from '../../lib/db.js';
import {tokens} from '../../lib/learn.js';
import {textNodes} from '../../lib/applyRules.js';
import {addOkWords} from '../../lib/hebDict.js';

const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const W='א-תA-Za-z0-9';
// הטקסט המסומן, או המילה שהסמן עומד בה
function pickText(ed){
  const sel=getSelection();if(!sel.rangeCount)return {text:'',prev:'',next:''};
  const r=sel.getRangeAt(0);if(!ed.contains(r.startContainer))return {text:'',prev:'',next:''};
  let text=sel.toString().trim();
  const n=r.startContainer;
  const full=n.nodeType===3?n.data:'';
  let a=r.startOffset,b=r.collapsed?r.startOffset:(n===r.endContainer?r.endOffset:full.length);
  if(!text&&n.nodeType===3){
    while(a>0&&new RegExp('['+W+'"\'״׳]').test(full[a-1]))a--;
    while(b<full.length&&new RegExp('['+W+'"\'״׳]').test(full[b]))b++;
    text=full.slice(a,b);
  }
  const prev=tokens(full.slice(0,a)).slice(-1)[0]||'',next=tokens(full.slice(b)).slice(0,1)[0]||'';
  return {text:text.replace(/^[,.;:!?"'()]+|[,.;:!?"'()]+$/g,''),prev,next};
}

export function useTeachPopup({ed,rules,settings,setSettings,refreshRules,setMsg,dirty,recount,onUndoPoint}){
  const [open,setOpen]=useState(false);
  const [w,setW]=useState('');const [to,setTo]=useState('');const [scope,setScope]=useState('all');
  const [pn,setPn]=useState({prev:'',next:''});const [err,setErr]=useState('');
  const toRef=useRef(null),range=useRef(null);
  function start(){
    const sel=getSelection();range.current=sel.rangeCount?sel.getRangeAt(0).cloneRange():null;
    const p=pickText(ed.current);setW(p.text);setTo(p.text);setPn({prev:p.prev,next:p.next});setScope('all');setErr('');setOpen(true);
    setTimeout(()=>{if(toRef.current){toRef.current.focus();toRef.current.select();}},0);
  }
  function close(){
    setOpen(false);ed.current.focus();
    if(range.current){const s=getSelection();s.removeAllRanges();s.addRange(range.current);}
  }
  // מתקן בכל התמליל הפתוח. מחזיר כמה מקומות
  function applyHere(wrong,right,ctxWord,side){
    const re=new RegExp('(?<!['+W+'])'+esc(wrong)+'(?!['+W+'])','g');let n=0;
    ed.current.querySelectorAll('p').forEach(p=>{
      // סימון "חשוד" על אותה מילה יורד, כדי שאפשר יהיה לתקן
      p.querySelectorAll('mark.lrn-f').forEach(m=>{if(m.textContent.trim()===wrong)m.replaceWith(document.createTextNode(m.textContent));});
      p.normalize();
      textNodes(p).forEach(node=>{
        const s=node.data;let m,last=0;const frag=document.createDocumentFragment();let any=false;
        re.lastIndex=0;
        while((m=re.exec(s))){
          if(ctxWord){
            const ok=side==='b'?tokens(s.slice(0,m.index)).slice(-1)[0]===ctxWord:tokens(s.slice(m.index+m[0].length)).slice(0,1)[0]===ctxWord;
            if(!ok)continue;
          }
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
      const ctxWord=scope==='b'?pn.prev:scope==='a'?pn.next:'';
      if(!ctxWord){
        const ex=rules.find(r=>r.source==='manual'&&r.wrong===wrong);
        if(ex)await updateRule(ex.id,{right,mode:'always',word:true});
        else await addRules([{wrong,right,word:true,source:'manual',mode:'always'}]);
      }else{
        const wr=tokens(wrong).join(' ');
        const ctx={[(scope==='b'?'b:':'a:')+ctxWord]:{fixed:0,kept:0,mode:'always'}};
        const ex=rules.find(r=>r.wrong===wr&&r.right===right&&r.source!=='manual');
        if(ex)await updateRule(ex.id,{contexts:{...(ex.contexts||{}),...ctx}});
        else await addRules([{wrong:wr,right,source:'context',mode:'learn',contexts:ctx}]);
      }
      // כללים שנלמדו בעבר ומתקנים את המילה הזאת למשהו אחר: לא בתוקף יותר (רק בכלל "תמיד")
      if(!ctxWord)for(const r of rules.filter(r=>r.source!=='manual'&&r.wrong===wrong&&r.right!==right&&r.mode!=='off'))await updateRule(r.id,{mode:'off'});
      onUndoPoint&&onUndoPoint();
      const n=applyHere(wrong,right,ctxWord,scope);
      refreshRules&&refreshRules();recount&&recount();dirty&&dirty();
      close();
      setMsg(`למדתי: "${wrong}" ← "${right}"${ctxWord?(scope==='b'?` (כשלפניה "${ctxWord}")`:` (כשאחריה "${ctxWord}")`):''}. תוקן ב-${n} מקומות בתמליל, ומעכשיו גם בכל עבודה חדשה.`);
    }catch(e){setErr('לא הצלחתי לשמור: '+e.message);}
  }
  async function teachOk(){
    const word=w.trim();if(!word)return;
    try{
      const ok=[...new Set([...(settings.okWords||[]),word])];
      setSettings({okWords:ok});addOkWords([word]);
      for(const r of rules.filter(r=>r.source!=='manual'&&r.wrong===word&&r.mode!=='off'))await updateRule(r.id,{mode:'off'});
      let n=0;ed.current.querySelectorAll('mark.lrn-f,mark.lrn-a').forEach(m=>{
        if(m.classList.contains('lrn-f')&&m.textContent.trim()===word){m.replaceWith(document.createTextNode(m.textContent));n++;}
      });
      ed.current.normalize();refreshRules&&refreshRules();recount&&recount();dirty&&dirty();
      close();setMsg(`"${word}" תקינה: לא תסומן ולא תתוקן יותר${n?`. ירדו ${n} סימונים`:''}.`);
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
        {pn.prev&&<label style={{marginInlineStart:10}}><input type="radio" checked={scope==='b'} onChange={()=>setScope('b')}/> רק כשלפניה "{pn.prev}"</label>}
        {pn.next&&<label style={{marginInlineStart:10}}><input type="radio" checked={scope==='a'} onChange={()=>setScope('a')}/> רק כשאחריה "{pn.next}"</label>}
      </div>
      <div className="row" style={{marginTop:8}}>
        <button className="btn btn-primary btn-sm" onClick={teachFix}>ללמד ולתקן בכל התמליל</button>
        <button className="btn btn-ok btn-sm" onClick={teachOk} title="לא לסמן ולא לתקן את המילה הזאת יותר">✓ המילה תקינה</button>
      </div>
      {err&&<p className="err">{err}</p>}
      <p className="tip">Enter מלמד, Esc סוגר. כל מה שלימדת מופיע בעמוד "הזיכרון", ושם אפשר לשנות או למחוק.</p>
    </div></div>);
  return {start,el};
}
