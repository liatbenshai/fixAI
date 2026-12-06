'use strict';
// מנוע הלמידה: משווה בין מה שהמערכת הפיקה לבין הנוסח הסופי שלך,
// ומחלץ ממנו טעויות חוזרות של תוכנת התמלול.
import {diffArrays} from 'diff';
import {stripAll,escRe,outsideMarks,parseLines,LM_OPEN,LM_SEP,LM_CLOSE} from './engine.js';

const WORD_CH='א-תA-Za-z0-9\'"״׳';
// מנרמל מילה להשוואה: בלי פיסוק, בלי סימונים
export function norm(tok){
  return stripAll(tok).replace(/[״]/g,'"').replace(/[׳]/g,"'")
    .replace(new RegExp('^[^'+WORD_CH+']+|[^'+WORD_CH+']+$','g'),'')
    .replace(/^['"]+|['"]+$/g,'');
}
export function tokens(text){
  return stripAll(text).split(/\s+/).map(norm).filter(Boolean);
}
// מהשורות של התמליל: רק התוכן, בלי שמות דוברים ובלי שורות הערה
export function contentOfLines(lines){
  return lines.filter(l=>!l.note).map(l=>l.content).join(' ');
}
// מטקסט חופשי (קובץ וורד סופי, או התצוגה הערוכה): מסירים תוויות דובר
export function contentOfText(text){
  return parseLines(text).map(l=>l.content).join(' ');
}

export const ruleKey=(w,r)=>w+'\u0001'+r;

// ביטחון: כמה פעמים תיקנת את זה, מול כמה פעמים זה הופיע והשארת כמו שהוא
export function confidence(r){
  return ((r.fixed||0)+1)/((r.fixed||0)+(r.kept||0)+2);
}

export const DEFAULT_LEARN={autoConf:0.8,autoMin:3,flagConf:0.25};

// מה כלל עושה בפועל בתמליל חדש
export function ruleAction(r,th=DEFAULT_LEARN){
  if(r.source==='manual')return 'manual';
  if(r.mode==='off')return 'off';
  if(r.mode==='always')return 'auto';
  const c=confidence(r);
  if(r.mode!=='flag' && c>=th.autoConf && (r.fixed||0)>=th.autoMin)return 'auto';
  if((r.fixed||0)>=1 && c>=th.flagConf)return 'flag';
  return 'off';
}

/* ---------- השוואה וחילוץ תיקונים ---------- */
const BAD_RIGHT=/^(?:לא ברור|\[לא ברור\])$/;
function acceptable(w,r){
  if(!w||!r||w===r)return false;
  if(/\d/.test(w)||/\d/.test(r))return false;        // מספרים ותאריכים מטופלים בכללים הקבועים
  if(BAD_RIGHT.test(r)||/לא ברור/.test(r))return false; // "לא ברור" זה לא תיקון, זה ויתור
  if(w.split(' ').length>3||r.split(' ').length>3)return false;
  return true;
}

// base: הטקסט שהמערכת הפיקה לפני הלמידה. final: הנוסח הסופי.
// rules: הכללים הקיימים, כדי לספור כמה פעמים כל אחד אושר או לא נדרש.
export function learnFromPair(baseText,finalText,rules=[]){
  const A=tokens(baseText), B=tokens(finalText);
  const parts=diffArrays(A,B);
  const eqA=new Array(A.length).fill(false);
  const found=new Map(); // key -> {wrong,right,count,examples}
  let ia=0, ib=0;
  const ctx=(i,len)=>A.slice(Math.max(0,i-4),i).join(' ')+' «'+A.slice(i,i+len).join(' ')+'» '+A.slice(i+len,i+len+4).join(' ');
  const addPair=(w,r,i,len)=>{
    if(!acceptable(w,r))return;
    const k=ruleKey(w,r);
    const f=found.get(k)||{wrong:w,right:r,count:0,examples:[]};
    f.count++; if(f.examples.length<3)f.examples.push(ctx(i,len));
    found.set(k,f);
  };
  for(let p=0;p<parts.length;p++){
    const part=parts[p];
    if(!part.added && !part.removed){
      for(let k=0;k<part.count;k++)eqA[ia+k]=true;
      ia+=part.count; ib+=part.count; continue;
    }
    // זוג: מחיקה ואחריה הוספה (או להפך) = החלפה
    const nx=parts[p+1];
    let R=null, Ad=null, startA=ia;
    if(part.removed && nx && nx.added){R=part.value;Ad=nx.value;p++;}
    else if(part.added && nx && nx.removed){Ad=part.value;R=nx.value;p++;}
    if(R && Ad){
      if(R.length<=3 && Ad.length<=3) addPair(R.join(' '),Ad.join(' '),startA,R.length);
      else if(R.length===Ad.length && R.length<=8){
        for(let k=0;k<R.length;k++) if(R[k]!==Ad[k]) addPair(R[k],Ad[k],startA+k,1);
      }
      ia+=R.length; ib+=Ad.length;
    }else if(part.removed){ia+=part.count;}
    else {ib+=part.count;}
  }
  // כללים קיימים: אושרו (תוקנו שוב) או הופיעו ונשארו כמו שהם
  // גם לתיקון חדש סופרים כמה פעמים אותה מילה נשארה במסמך הזה, כדי שתיקון חד-פעמי של מילה נפוצה לא יסומן בכל מקום
  const fixed={}, kept={};
  const byFirst=new Map(), seen=new Set();
  const track=(wrong,right)=>{
    const k=ruleKey(wrong,right); if(seen.has(k))return; seen.add(k);
    const t=wrong.split(' ');
    if(!byFirst.has(t[0]))byFirst.set(t[0],[]);
    byFirst.get(t[0]).push({k,t});
  };
  rules.forEach(r=>{
    if(r.source==='manual')return;
    const k=ruleKey(r.wrong,r.right);
    if(found.has(k))fixed[k]=found.get(k).count;
    track(r.wrong,r.right);
  });
  found.forEach(f=>track(f.wrong,f.right));
  for(let i=0;i<A.length;i++){
    if(!eqA[i])continue;
    const list=byFirst.get(A[i]); if(!list)continue;
    list.forEach(({k,t})=>{
      for(let j=0;j<t.length;j++) if(A[i+j]!==t[j]||!eqA[i+j])return;
      kept[k]=(kept[k]||0)+1;
    });
  }
  return {
    candidates:[...found.values()].sort((a,b)=>b.count-a.count),
    fixed, kept,
    stats:{baseWords:A.length,finalWords:B.length,
      changed:A.length-eqA.filter(Boolean).length}
  };
}

/* ---------- החלת הכללים הנלמדים על תמליל חדש ---------- */
export function makeLearnFn(rules,th=DEFAULT_LEARN){
  const best=new Map(); // wrong -> {rule,action}
  rules.forEach(r=>{
    const action=ruleAction(r,th);
    if(action==='off'||action==='manual')return;
    const cur=best.get(r.wrong);
    const score=(action==='auto'?2:1)+confidence(r);
    if(!cur||score>cur.score)best.set(r.wrong,{rule:r,action,score});
  });
  if(!best.size)return null;
  const keys=[...best.keys()].sort((a,b)=>b.length-a.length);
  // גבול מילה: לא אות לפני/אחרי, וגם לא ראשי תיבות כמו עו"ד
  const re=new RegExp('(?<![א-תA-Za-z0-9]|[א-תA-Za-z]["\'״׳])('+keys.map(k=>k.split(' ').map(escRe).join('\\s+')).join('|')+')(?![א-תA-Za-z0-9]|["\'״׳][א-תA-Za-z])','g');
  return (s,ls)=>outsideMarks(s,seg=>seg.replace(re,m=>{
    const b=best.get(m.replace(/\s+/g,' ')); if(!b)return m;
    if(b.action==='auto'){ls.auto++;return LM_OPEN+'a'+b.rule.id+LM_SEP+b.rule.right+LM_CLOSE;}
    ls.flag++;return LM_OPEN+'f'+b.rule.id+LM_SEP+m+LM_CLOSE;
  }));
}
