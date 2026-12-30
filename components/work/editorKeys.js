'use client';
/* מקשי העורך במסך העבודה: Tab (דובר לפי אות, שם ו-Tab, Tab פעמיים), Enter (דיאלוג, כותרות סעיף והחלטה,
   חסימה בלי סימן פיסוק), Backspace בתחילת פסקה (איחוד עם הקודמת).
   ctx מגיע מ-WorkScreen: ההפניות (ed, spRef, navSnap, lastTab) והפעולות (splitAt, recount, dirty...) */
import {headingOf,subNumber} from '../../lib/doc.js';
import {codeFor,colorOf} from '../../lib/speakers.js';
import {endsWithMark} from '../../lib/typing.js';
import {spOf,textBefore,textAfter,caretToStart,tidyInner,caretAtOffset,setSpeakerOn} from './dom.js';

export function handleTab(ctx,e,sel,r,p){
  const {spRef,setSpeakers,navSnap,lastTab,recount,dirty,setMsg,splitCont,applyCode}=ctx;
    e.preventDefault();
    if(!p||!r.collapsed)return;
    // Tab פעמיים: פסקה חדשה של אותו דובר (המשך)
    const now=Date.now();
    if(now-lastTab.current<700){lastTab.current=0;splitCont(p,r.startContainer,r.startOffset);return;}
    const n=r.startContainer,o=r.startOffset;
    // שם ואז Tab, בפסקה שיש בה רק את השם: הדובר הזה לפסקה. שם חדש נוסף לרשימת הדוברים עם אות פנויה
    {
      const body=textBefore(p,n,o).replace(/\u00a0/g,' ').trim();
      // "סעיף 1" ואז Tab: זה סעיף, לא דובר. מוסיפים נקודתיים, וממשיכים לכתוב את שם הסעיף (Enter הופך לכותרת)
      if(/^(?:ו?[בל]?)(?:תת[\s-]*סעיף|סעיף|החלט(?:ה|ות))(?:\s|$)/.test(body)&&!textAfter(p,n,o).trim()){
        lastTab.current=0;
        const tail=textBefore(p,n,o).replace(/\u00a0/g,' ');
        document.execCommand('insertText',false,/:\s*$/.test(tail)?'':(/\s$/.test(tail)?': ':': '));
        dirty();return;
      }
      if(body.length>=2&&!/\d/.test(body)&&!textAfter(p,n,o).trim()&&body.length<=30&&body.split(/\s+/).length<=4&&!/[.,?!:;()]/.test(body)&&!spRef.current.some(x=>x.code===body)&&!spRef.current.some(x=>x.code&&x.code===body.split(/\s+/).pop())
        &&!(navSnap.current&&navSnap.current.p===p&&p.textContent.length===navSnap.current.text.length+1&&spRef.current.some(x=>x.code===body.slice(-1)))){
        lastTab.current=0;navSnap.current=null;
        let sp=spRef.current.find(x=>x.name===body);let added=false;
        if(!sp){
          const list=spRef.current;
          sp={name:body,gender:'',code:codeFor({name:body},new Set(list.map(x=>x.code))),color:colorOf(list.length)};
          spRef.current=[...list,sp];setSpeakers(spRef.current);added=true;
        }
        const b=spOf(p);[...p.childNodes].forEach(c=>{if(c!==b)c.remove();});
        p.classList.remove('tagline','h1','h2','h3');
        setSpeakerOn(p,sp);p.appendChild(document.createElement('br'));caretToStart(p);recount();dirty();
        if(added)setMsg(`נוסף דובר חדש: "${sp.name}"${sp.code?`, האות שלו ${sp.code}`:''}.`);
        return;
      }
    }
    // הדובר לפי האות שלו (אפשר לשנות אותה בלוח הדוברים)
    const ch=n.nodeType===3&&o>=1?n.data[o-1]:'',prev=n.nodeType===3&&o>=2?n.data[o-2]:'';
    const sp=ch&&spRef.current.find(x=>x.code===ch);
    const ns0=navSnap.current;
    const navCase=!!(sp&&ns0&&ns0.p===p&&p.textContent.length===ns0.text.length+1&&spOf(p));
    if(!sp||(!navCase&&prev&&!/[\s\u00a0]/.test(prev))){lastTab.current=now;return;}
    lastTab.current=0;
    const ns=navSnap.current;navSnap.current=null;
    n.deleteData(o-1,1);
    if(navCase&&p.textContent===ns.text){
      // אחרי החלפת הדובר הסמן עומד בתחילת הטקסט של הפסקה, ליד השם (כך ליאת עובדת)
      setSpeakerOn(p,sp);caretToStart(p);recount();dirty();
      setMsg('הדובר של הפסקה הוחלף ל"'+sp.name+'".');return;
    }
    applyCode(sp,p,n,o-1);
    return;
}

export function handleEnter(ctx,e,sel,r,p){
  const {ed,spRef,recount,dirty,setMsg,splitAt,atTextStart,tr}=ctx;
    e.preventDefault();
    if(!r.collapsed)r.deleteContents();
    // "סעיף 1: ..." או "החלטה סעיף 1: ..." בסוף פסקה: הופך לכותרת, והדובר עובר לפסקה הבאה
    let headSp=null;
    if(!p.classList.contains('h1')&&!p.classList.contains('h2')&&!p.classList.contains('h3')&&!textAfter(p,r.startContainer,r.startOffset).trim()){
      const b0=spOf(p);const body=p.textContent.slice(b0?b0.textContent.length:0);
      const h=headingOf(body);
      if(h){
        const was=b0?b0.textContent.replace(/:\s*$/,''):null;
        let n=h.n;
        if(h.lvl===1&&n==null){const all=[...ed.current.querySelectorAll('p')];n=all.slice(0,all.indexOf(p)).filter(x=>x.classList.contains('h1')).length+1;}
        if(h.lvl===3&&n==null){const all=[...ed.current.querySelectorAll('p')];n=subNumber(all.slice(0,all.indexOf(p)).filter(x=>/\bh[13]\b/.test(x.className)).map(x=>({h:x.classList.contains('h1')?1:3,text:x.textContent})));}
        p.textContent=h.lvl===1?n+'. '+h.title:h.lvl===3?n+' '+h.title:h.title;
        p.classList.remove('tagline');p.classList.add('h'+h.lvl);
        const c=document.createRange();c.setStart(p.firstChild,p.firstChild.length);c.collapse(true);sel.removeAllRanges();sel.addRange(c);
        headSp=(was&&spRef.current.find(x=>x.name===was))||null;
        const r3=sel.getRangeAt(0);const np=splitAt(p,r3.startContainer,r3.startOffset);
        if(headSp){setSpeakerOn(np,headSp);if(!np.querySelector('br'))np.appendChild(document.createElement('br'));}
        recount();caretToStart(np);dirty();return;
      }
    }
    // כמו ב-YB: לא יורדים שורה אם הפסקה לא נגמרת בסימן פיסוק
    if(tr.blockNoPunct){
      const bt=textBefore(p,r.startContainer,r.startOffset);
      if(bt.trim()&&!endsWithMark(bt)){
        if(tr.autoPeriod){
          const n=r.startContainer,o=r.startOffset;
          let k=o;if(n.nodeType===3)while(k>0&&/[\s\u00a0]/.test(n.data[k-1]))k--;
          if(n.nodeType===3){n.insertData(k,'.');const c=document.createRange();c.setStart(n,o+1);c.collapse(true);sel.removeAllRanges();sel.addRange(c);}
        }else{setMsg('אי אפשר לרדת שורה: הפסקה לא נגמרת בסימן פיסוק.');p.classList.add('nopunct');setTimeout(()=>p.classList.remove('nopunct'),900);return;}
      }
    }
    const r2=sel.getRangeAt(0);
    if((e.shiftKey||tr.dialog===false)&&atTextStart(p,r2.startContainer,r2.startOffset))return;
    const np=splitAt(p,r2.startContainer,r2.startOffset);
    // דיאלוג: Enter עובר לדובר שדיבר לפני הנוכחי (ליאת, לודה, ליאת...). Tab פעמיים או Shift+Enter ממשיכים את אותו דובר.
    // אם אין דובר קודם אחר, או שהשם שלו לא ברשימה, הפסקה החדשה ממשיכה את הדובר הנוכחי ולא נשארת בלי דובר
    const nameOf=x=>{const b=spOf(x);return b?b.textContent.replace(/:\s*$/,''):null;};
    let q=p,cur=null;while(q&&!(cur=nameOf(q)))q=q.previousElementSibling;
    let sp=null;
    if(!e.shiftKey&&tr.dialog!==false){
      let other=null;if(q)for(let x=q.previousElementSibling;x;x=x.previousElementSibling){const n=nameOf(x);if(n&&n!==cur){other=n;break;}}
      sp=other&&spRef.current.find(x=>x.name===other);
    }
    if(!sp&&cur)sp=spRef.current.find(x=>x.name===cur);
    if(sp){setSpeakerOn(np,sp);if(!np.textContent.replace(sp.name+':','').trim()&&!np.querySelector('br'))np.appendChild(document.createElement('br'));recount();}
    caretToStart(np);dirty();setMsg(m=>m.startsWith('אי אפשר לרדת')?'':m);
    return;
}

// Backspace בתחילת הטקסט של פסקה: מאחד אותה עם הפסקה הקודמת
export function handleBackspace(ctx,e,sel,r,p){
  const {recount,dirty}=ctx;
  if(textBefore(p,r.startContainer,r.startOffset).replace(/[\s ]/g,''))return;
    const prevP=p.previousElementSibling;
    if(!prevP||prevP.nodeName!=='P')return;
    e.preventDefault();
    const b=spOf(p);if(b)b.remove();
    const k=prevP.textContent.replace(/[\s ]+$/,'').length;
    prevP.appendChild(document.createTextNode(' '));
    while(p.firstChild)prevP.appendChild(p.firstChild);
    p.remove();tidyInner(prevP);
    caretAtOffset(prevP,k);
    recount();dirty();
}
