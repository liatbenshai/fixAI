// החלת הכללים של היום על עבודה קיימת: תיקונים שנלמדו (אוטומטיים ולבדיקה) ומילון קבוע.
// מחשבים קודם רשימת שינויים לאישור, ורק אחר כך משנים את התמליל. הסימונים זהים לעיבוד הראשון,
// כך שאפשר לעבור עליהם ב"לבדיקה" ולהחזיר כל אחד.
import {outsideExplicitCuts} from './speakerV2/cutFormat.js';
import {isOverlapNoteText} from './speakerV2/overlapFormat.js';
import {makeLearnFn,DEFAULT_LEARN,withJobs} from './learn.js';
import {withKnown} from './knownFixes.js';
import {isWord,isOk,addOkWords,dictReady} from './hebDict.js';
import {manualMatcher} from './prefix.js';
import {findAgreement} from './verbs.js';
import {escRe,escPhrase,LM_OPEN,LM_SEP,LM_CLOSE,MK_OPEN,MK_CLOSE,dropFillers,setRepeatKeep} from './engine.js';

function thOf(settings){
  return withJobs({...DEFAULT_LEARN,...Object.fromEntries(['autoConf','autoMin','flagConf'].filter(k=>settings&&settings[k]!=null).map(k=>[k,+settings[k]]))},settings);
}
// הטקסט שאפשר לגעת בו: לא שם הדובר, לא נקודות זמן, ולא מה שכבר מסומן
export function textNodes(p){
  const out=[];const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
  for(let n=w.nextNode();n;n=w.nextNode()){
    if(n.parentElement&&n.parentElement.closest('b.sp,span.tm,mark'))continue;
    if(n.data.trim())out.push(n);
  }
  return out;
}
// מפרק את הפלט עם הסימונים לקטעים, ומוצא לכל סימון את הטקסט המקורי שהוחלף
function segmentsOf(orig,out){
  const segs=[];let i=0,pos=0;
  const re=new RegExp(`${MK_OPEN}([^${MK_CLOSE}]*)${MK_CLOSE}|${LM_OPEN}([afv])([^${LM_SEP}]*)${LM_SEP}([^${LM_CLOSE}]*)${LM_CLOSE}`,'g');
  let m;const parts=[];
  while((m=re.exec(out))){parts.push({lit:out.slice(i,m.index)});parts.push(m[1]!=null?{kind:m[1]===''?'ah':'dict',text:m[1]}:{kind:m[2],tag:m[3],text:m[4]});i=re.lastIndex;}
  parts.push({lit:out.slice(i)});
  for(let k=0;k<parts.length;k++){
    const s=parts[k];
    if(s.lit!=null){segs.push({lit:s.lit});pos+=s.lit.length;continue;}
    const next=parts[k+1]&&parts[k+1].lit;
    let end=next?orig.indexOf(next,pos):orig.length;if(end<0)end=pos+s.text.length;
    segs.push({...s,before:orig.slice(pos,end)});pos=end;
  }
  return segs;
}

/* root: התמליל במסך. מחזיר {nodes:[{node, segs}], changes:[{id, kind, before, after, ctx, line}]} */
export function planRules(root,{rules,settings,meeting,verbsOnly,onlyRules}){
  addOkWords(settings&&settings.okWords);setRepeatKeep(settings);
  const always=(onlyRules?rules:withKnown(rules)).filter(r=>r.source==='manual'&&r.mode!=='off'&&r.wrong);
  const learnFn=onlyRules?null:makeLearnFn((rules||[]).filter(r=>r.source!=='manual'),thOf(settings),{contextV2:true,isWord,isOk,okCtx:settings&&settings.okCtx});
  const dict=always.map(d=>({mm:manualMatcher(d.wrong,d.right,d.word,escPhrase)}));
  const nodes=[],changes=[];let id=0;
  [...root.querySelectorAll('p')].forEach((p,pi)=>{
    if(!p.querySelector?.('b.sp')&&isOverlapNoteText(p.textContent,settings?.params))return;
    textNodes(p).forEach(node=>{
      const orig=node.data;let s=orig;
      if(!verbsOnly){
      // ישיבה: "אה" נמחק
      if(!onlyRules&&meeting&&(settings.opts||{}).optDropAh!==false)s=dropFillers(s,MK_OPEN+MK_CLOSE);
      dict.forEach(({mm})=>{s=outsideExplicitCuts(s,part=>part.replace(mm.re,(m,pre,pfx)=>{const o=mm.sub(m,pre,pfx,t=>MK_OPEN+t+MK_CLOSE);return o==null?m:o;}));});
      if(learnFn)s=outsideExplicitCuts(s,part=>learnFn(part,{auto:0,flag:0}));
      }
      // התאמת גוף בפעלים (אני לא יהיה ← אהיה): רק כהצעה לאישור
      if(!onlyRules&&(verbsOnly||(settings&&settings.verbAgree!==false))){
        const skip=[...s.matchAll(new RegExp(`${LM_OPEN}[^${LM_CLOSE}]*${LM_CLOSE}|${MK_OPEN}[^${MK_CLOSE}]*${MK_CLOSE}`,'g'))].map(m=>[m.index,m.index+m[0].length]);
        findAgreement(s,skip,{isWord:dictReady()?isWord:null}).reverse().forEach(v=>{
          s=s.slice(0,v.index)+LM_OPEN+'v'+v.pron+LM_SEP+v.to+LM_CLOSE+s.slice(v.index+v.length);
        });
      }
      if(s===orig)return;
      const segs=segmentsOf(orig,s);
      let any=false;
      segs.forEach((g,k)=>{
        if(g.lit!=null)return;
        if(g.kind!=='f'&&g.before===g.text){g.skip=true;return;}
        g.id=++id;any=true;
        const left=segs.slice(Math.max(0,k-1),k).map(x=>x.lit!=null?x.lit:x.before).join('').slice(-30);
        const right=segs.slice(k+1,k+2).map(x=>x.lit!=null?x.lit:x.before).join('').slice(0,30);
        changes.push({id:g.id,kind:g.kind,before:g.before,after:g.text,left,right,line:pi+1,
          ...(g.kind==='v'?{why:`אחרי "${g.tag}" הצורה היא "${g.text}". אולי נכון, תבדקי לפני האישור`}:{})});
      });
      if(any)nodes.push({node,segs});
    });
  });
  return {nodes,changes};
}

// מחיל רק את השינויים שנבחרו (ids). מחזיר כמה הוחלו
export function applyPlan(plan,ids){
  const on=new Set(ids);let n=0;
  plan.nodes.forEach(({node,segs})=>{
    if(!node.parentNode)return;
    if(!segs.some(g=>g.id&&on.has(g.id)))return;
    const frag=document.createDocumentFragment();
    segs.forEach(g=>{
      if(g.lit!=null){if(g.lit)frag.appendChild(document.createTextNode(g.lit));return;}
      if(!g.id||!on.has(g.id)){frag.appendChild(document.createTextNode(g.before));return;}
      n++;
      if(g.kind==='ah')return;   // "אה" שנמחק
      const mk=document.createElement('mark');
      if(g.kind==='sp'||g.kind==='pn'||g.kind==='v')mk.className='spf';
      else if(g.kind!=='dict'){const [rid,ctx]=g.tag.split('~');mk.className='lrn-'+g.kind;mk.dataset.id=rid;mk.dataset.ctx=ctx||'';}
      mk.textContent=g.text;frag.appendChild(mk);
    });
    node.parentNode.replaceChild(frag,node);
  });
  return n;
}
