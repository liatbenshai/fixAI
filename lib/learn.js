'use strict';
// מנוע הלמידה: משווה בין מה שהמערכת הפיקה לבין הנוסח הסופי שלך,
// ומחלץ ממנו טעויות חוזרות של תוכנת התמלול.
import {speechWords,changeRisk} from './fidelityV2/wordEvidence.js';
import {isCutToken} from './speakerV2/cutFormat.js';
import {contextDecision,chooseContextCandidate,wordKnowledge} from './learningV2/contextPolicy.js';
import {withoutOverlapNotes} from './speakerV2/overlapFormat.js';
import {diffTokens} from './diffTokens.js';
import {stripAll,escRe,outsideMarks,parseLines,LM_OPEN,LM_SEP,LM_CLOSE} from './engine.js';
import {numStyleFromEdit} from './numbers.js';
import {PFX_SRC,normRule,splitsOf,prefixOk} from './prefix.js';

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
export function contentOfText(text,params){
  return withoutOverlapNotes(parseLines(text).map(l=>({speaker:l.speaker,text:l.content})),params);
}

export const ruleKey=(w,r)=>w+'\u0001'+r;

// ביטחון: כמה פעמים תיקנת את זה, מול כמה פעמים זה הופיע והשארת כמו שהוא
export function confidence(r){
  return ((r.fixed||0)+1)/((r.fixed||0)+(r.kept||0)+2);
}

export const DEFAULT_LEARN={autoConf:0.75,autoMin:2,flagConf:0.25};
// תיקון אוטומטי רק אחרי שתוקן בשתי עבודות שונות (תיקון של שם או מילה בעבודה אחת לא הופך לכלל).
// ספירת העבודות נשמרת בהגדרות: settings.ruleJobs = {'שגוי\u0001נכון': [מספר עבודות, שם העבודה האחרונה]}. רק כללים חדשים שנלמדו אחרי העדכון נספרים. כלל קיים בלי רשומה לא משתנה.
export const MIN_JOBS=2;
export const withJobs=(th,settings)=>({...th,jobs:(settings&&settings.ruleJobs)||{},distinctJobs:(settings&&settings.ruleWorksV2)||{}});
export const jobsOfRule=(r,th)=>{if(!th||!th.jobs)return 99;const e=th.jobs[r.wrong+'\u0001'+r.right];return e?e[0]:99;};   // כלל בלי רשומה (כל מה שנלמד עד היום) נשאר כמו שהיה
// מעדכן את ספירת העבודות אחרי למידה. jobs: המפה הקיימת, keys: המפתחות שתוקנו עכשיו, existing: קבוצת מפתחות של כללים שכבר שמורים
export function bumpJobs(jobs,keys,existing,name,keep){
  const out={...(jobs||{})};
  keys.forEach(k=>{
    const prev=out[k];
    if(prev&&name&&prev[1]===name)return;   // אותה עבודה שנלמדה בכמה שלבים נספרת פעם אחת
    if(!prev&&existing.has(k))return;          // כלל קיים שלא נספר: נשאר מבוסס, בלי רשומה
    out[k]=[(prev?prev[0]:0)+1,name||''];
  });
  Object.keys(out).forEach(k=>{if(!(keep.has(k)||keys.includes(k)))delete out[k];});
  return out;
}

// מה כלל עושה בפועל בתמליל חדש
export function ruleAction(r,th=DEFAULT_LEARN){
  if(r.source==='manual')return 'manual';
  if(r.source==='context' && r.mode==='learn' && !(r.fixed>0))return 'off';
  if(r.mode==='off')return 'off';
  if(r.mode==='always')return 'auto';
  const c=confidence(r);
  if(r.mode!=='flag' && c>=th.autoConf && (r.fixed||0)>=th.autoMin && jobsOfRule(r,th)>=MIN_JOBS)return 'auto';
  if((r.fixed||0)>=1 && c>=th.flagConf)return 'flag';
  return 'off';
}

/* ---------- השוואה וחילוץ תיקונים ---------- */
const BAD_RIGHT=/^(?:לא ברור|\[לא ברור\])$/;
function acceptable(w,r){
  if(!w||!r||w===r)return false;
  // מספרים ותאריכים מטופלים בכללים הקבועים. חריג: צירוף של מילה וספרות ("מיליון 200" ← "1.200 מיליון")
  const wt=w.split(' ');
  const mixed=wt.length>=2&&/\d/.test(w)&&wt.some(x=>/[א-תA-Za-z]/.test(x));
  if(!mixed&&(/\d/.test(w)||/\d/.test(r)))return false;
  if(BAD_RIGHT.test(r)||/לא ברור/.test(r))return false; // "לא ברור" זה לא תיקון, זה ויתור
  if(w.split(' ').length>3||r.split(' ').length>3)return false;
  return true;
}

// האם שתי מילים נראות כשיבוש וכתיב נכון שלו (ולא שתי מילים שונות שהוחלפו בניסוח מחדש)
export function looksLikeSpellFix(a,b){
  if(a.length<3||b.length<3)return false;
  const m=a.length,n=b.length;let prev=Array.from({length:n+1},(_,j)=>j);
  for(let i=1;i<=m;i++){const cur=[i];for(let j=1;j<=n;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur;}
  return prev[n]<=Math.max(1,Math.floor(Math.max(m,n)*0.4));
}

// מרחק כתיב בין שתי מילים, עם משקל נמוך לשיבושים שנשמעים אותו דבר (ת/ט, כ/ק, ס/ש, ע/א...) ולאותיות קריאה (א, ה, ו, י)
const FIN={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
const SOUND=new Set(['תט','כק','סש','סצ','עא','חכ','בו','בפ','גק','דט','זס','טק','כח','הא','הח','שצ']);
const WEAK=new Set(['א','ה','ו','י','ע']);
const baseW=w=>String(w||'').replace(/["'״׳.\-]/g,'').replace(/[ךםןףץ]/g,c=>FIN[c]);
export function wordDist(x,y){
  const a=[...baseW(x)],b=[...baseW(y)];
  const m=a.length,n=b.length;
  const sub=(p,q)=>p===q?0:(SOUND.has(p+q)||SOUND.has(q+p)?0.5:1);
  const del=c=>WEAK.has(c)?0.5:1;
  const d=Array.from({length:m+1},()=>new Array(n+1).fill(0));
  for(let i=1;i<=m;i++)d[i][0]=d[i-1][0]+del(a[i-1]);
  for(let j=1;j<=n;j++)d[0][j]=d[0][j-1]+del(b[j-1]);
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++){
    d[i][j]=Math.min(d[i-1][j]+del(a[i-1]),d[i][j-1]+del(b[j-1]),d[i-1][j-1]+sub(a[i-1],b[j-1]));
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);   // החלפת סדר שתי אותיות
  }
  return d[m][n];
}
// האם שתי מילים הן שיבוש וכתיב נכון שלו: קרובות בכתיב או בצליל, או תעתיק ללטינית ("וואטסאפ" ← WhatsApp), או ראשי תיבות ("שח" ← ש"ח)
function wordClose(x,y){
  if(x===y)return false;
  if(/[A-Za-z]/.test(x+y))return true;
  if(/["״׳'.]/.test(x+y)&&baseW(x)===baseW(y).replace(/[^א-ת]/g,''))return true;
  const a=baseW(x),b=baseW(y);
  if(Math.min(a.length,b.length)<2)return false;
  const thr=Math.max(1,0.36*Math.max(a.length,b.length));
  return wordDist(a,b)<=thr&&(Math.min(a.length,b.length)>=3||wordDist(a,b)<=1);
}
// תיקון כתיב או שמיעה: אותו מספר מילים והמילים קרובות זו לזו (או צירוף/פיצול של אותה מילה). ניסוח מחדש והחלפת מילה באחרת לא נלמדים
export function spellLike(w,r){
  const a=String(w||'').split(' '),b=String(r||'').split(' ');
  if(a.length!==b.length){const A=a.join(''),B=b.join('');return A===B||wordClose(A,B);}   // רווח שנוסף או הוסר (ש אתה ← שאתה) הוא תיקון כתיב
  return a.some((x,i)=>x!==b[i])&&a.every((x,i)=>x===b[i]||wordClose(x,b[i]));
}

/* ---------- הקשר ----------
   לכל טעות נשמרים גם ההקשרים שבהם תיקנת אותה: שתי המילים שאחריה ("a:פה אחד")
   ושתי המילים שלפניה ("b:בכל"). לכל הקשר מונים משלו, כך שמילה שנכונה בדרך כלל
   ("הושאר") תתוקן רק במקום שבו ההקשר מראה שזו טעות ("הושאר פה אחד"). */
export const ctxKeysAt=(A,i,len)=>{
  const out=[];
  const af=A.slice(i+len,i+len+2).join(' '), bf=A.slice(Math.max(0,i-2),i).join(' ');
  if(af)out.push('a:'+af); if(bf)out.push('b:'+bf);
  const b=A[i-1],a=A[i+len];
  if(b&&a&&!/[|]/.test(b+a))out.push('c:'+b+'|'+a);
  return out;
};
export function ctxMatch(key,before,after){
  // c:לפני|אחרי: הקשר משני הצדדים ("אין בו | עוגנים בקצה" וכו'), שני הצדדים חייבים להתאים
  if(key[0]==='c'){
    const [bs,as]=key.slice(2).split('|');
    const bw=(bs||'').split(' ').filter(Boolean),aw=(as||'').split(' ').filter(Boolean);
    if(bw.length){const off=before.length-bw.length;if(off<0)return false;for(let j=0;j<bw.length;j++)if(before[off+j]!==bw[j])return false;}
    for(let j=0;j<aw.length;j++)if(after[j]!==aw[j])return false;
    return !!(bw.length||aw.length);
  }
  const w=key.slice(2).split(' ');
  if(key[0]==='a'){for(let j=0;j<w.length;j++)if(after[j]!==w[j])return false;return true;}
  const off=before.length-w.length; if(off<0)return false;
  for(let j=0;j<w.length;j++)if(before[off+j]!==w[j])return false;
  return true;
}
// דוגמת הקשר לטקסט: "אין בו [עוגנים] בקצה"
export function ctxExample(key,word){
  if(key[0]==='c'){const [b,a]=key.slice(2).split('|');return [b,'['+word+']',a].filter(Boolean).join(' ');}
  return key[0]==='a'?'['+word+'] '+key.slice(2):key.slice(2)+' ['+word+']';
}
export function ctxLabel(key){
  if(key[0]==='c'){const [b,a]=key.slice(2).split('|');return 'בהקשר "'+(b?b+' ':'')+'___'+(a?' '+a:'')+'"';}
  return (key[0]==='a'?'כשאחריה ':'כשלפניה ')+'"'+key.slice(2)+'"';}
export function ctxAction(c,th=DEFAULT_LEARN){
  if(c.mode==='always')return 'auto';
  if(c.mode==='off')return 'off';
  const conf=((c.fixed||0)+1)/((c.fixed||0)+(c.kept||0)+2);
  if(c.mode!=='flag' && conf>=th.autoConf && (c.fixed||0)>=th.autoMin)return 'auto';
  if((c.fixed||0)>=1 && conf>=th.flagConf)return 'flag';
  return 'off';
}

// הקשר שליאת לימדה בעצמה (mode always) או שהוכח שוב ושוב: כלל כזה לא נמחק, לא מנוקה ולא מכובה אוטומטית
export const hasTaughtContext=r=>Object.values((r&&r.contexts)||{}).some(c=>c&&c.mode==='always');   // רק הקשר שהיא לימדה במפורש; הקשר שנרשם אוטומטית (fixed>=2) לא מוכיח שהכלל נכון

// מה הכלל עושה מחוץ להקשרים שלו.
// כל התיקונים הגיעו מהקשר אחד, ומחוץ לו המילה נשארה: מחוץ להקשר לא מסמנים ('ctx').
export function generalAction(r,th=DEFAULT_LEARN){
  const a=ruleAction(r,th);
  if(a==='manual'||(r.mode||'learn')!=='learn')return a;
  if(r.source==='context' && !(r.fixed>0))return 'ctx';
  if((r.kept||0)>0 && (r.fixed||0)>=2 && Object.values(r.contexts||{}).some(c=>(c.fixed||0)>=(r.fixed||0)))return 'ctx';
  return a;
}

// תצוגת מצב של המנוע החדש: ללא הקשר, או בהקשרים שהוגדרו; אינה משנה את הכלל.
export function contextRuleStatus(r,th=DEFAULT_LEARN,isWord){
  const general=generalAction(r,th);
  if(general==='manual')return general;
  const knowledge=wordKnowledge(r.wrong,isWord);
  const status=hits=>contextDecision({r,general,hits,knowledge,th})?.action||'off';
  const outside=status([]);
  if(outside!=='off')return outside;
  return Object.entries(r.contexts||{}).some(([key,c])=>status([{key,c,action:ctxAction(c,th),ev:c.mode&&c.mode!=='learn'?99:(c.fixed||0)+(c.kept||0)}])!=='off')?'ctx':'off';
}
export function contextStatusFor(r,key,c,th=DEFAULT_LEARN,isWord){
  return contextDecision({r,general:generalAction(r,th),hits:[{key,c,action:ctxAction(c,th),ev:c.mode&&c.mode!=='learn'?99:(c.fixed||0)+(c.kept||0)}],knowledge:wordKnowledge(r.wrong,isWord),th})?.action||'off';
}

// base: הטקסט שהמערכת הפיקה לפני הלמידה. final: הנוסח הסופי.
// rules: הכללים הקיימים, כדי לספור כמה פעמים כל אחד אושר או לא נדרש.
export function learnFromPair(baseText,finalText,rules=[],knownAfter=[]){
  const tokenData=text=>{
    const words=[],cuts=new Set();
    for(const raw of stripAll(text).split(/\s+/)){
      const word=norm(raw);if(!word)continue;
      if(isCutToken(raw))cuts.add(words.length);words.push(word);
    }
    return {words,cuts};
  };
  const {words:A,cuts:cutA}=tokenData(baseText),{words:B,cuts:cutB}=tokenData(finalText);
  const touchesCut=(a,b)=>{for(let i=a;i<b;i++)if(cutA.has(i))return true;return false;};
  const touchesFinalCut=(a,b)=>{for(let i=a;i<b;i++)if(cutB.has(i))return true;return false;};
  // צורות מספרים: "סעיף שלוש נקודה שלוש" שתיקנת ל"סעיף 3.3"
  const numStyles={dotted:0,after:[]};
  const skipped=[];   // תיקונים שנראים כניסוח מחדש ולכן לא נלמדו
  const parts=diffTokens(A,B);
  const eqA=new Array(A.length).fill(false);
  const found=new Map(); // key -> {wrong,right,count,examples,ctx}
  let ia=0, ib=0;
  const ex=(i,len)=>A.slice(Math.max(0,i-4),i).join(' ')+' «'+A.slice(i,i+len).join(' ')+'» '+A.slice(i+len,i+len+4).join(' ');
  const addPair=(w,r,i,len)=>{
    if(acceptable(w,r)&&!(spellLike(w,r)||/\d/.test(w+r))){if(skipped.length<400)skipped.push(w+' ← '+r);return;}
    if(!acceptable(w,r))return;   // לומדים רק תיקוני כתיב (לא ניסוח מחדש, לא החלפת מילה במילה אחרת)
    // תיקון עם תחילית נלמד כתיקון של המילה הבסיסית ("בירייה רחבה" ← "ירייה רחבה"), והוא חל על כל התחיליות
    ({wrong:w,right:r}=normRule(w,r));
    const k=ruleKey(w,r);
    const f=found.get(k)||{wrong:w,right:r,count:0,examples:[],ctx:{}};
    f.count++; if(f.examples.length<3)f.examples.push(ex(i,len));
    ctxKeysAt(A,i,len).forEach(c=>{f.ctx[c]=(f.ctx[c]||0)+1;});
    found.set(k,f);
  };
  for(let p=0;p<parts.length;p++){
    const part=parts[p];
    if(!part.added && !part.removed){
      for(let k=0;k<part.count;k++){eqA[ia+k]=true;if(cutB.has(ib+k))cutA.add(ia+k);}
      ia+=part.count; ib+=part.count; continue;
    }
    // זוג: מחיקה ואחריה הוספה (או להפך) = החלפה
    const nx=parts[p+1];
    let R=null, Ad=null, startA=ia;
    // סידור מחדש של צירוף עם מספר: "מיליון 200" ← "1.200 מיליון". ה-diff רואה "הוספה, מילה שנשארה, מחיקה" ומפצל. מאחדים (רק כשיש ספרה)
    const nn=parts[p+2];
    if(nx&&nn&&!nx.added&&!nx.removed&&nx.count===1&&((part.added&&nn.removed)||(part.removed&&nn.added))){
      const m=nx.value[0];
      const rr=part.added?[m,...nn.value]:[...part.value,m], aa=part.added?[...part.value,m]:[m,...nn.value];
      if(rr.some(x=>/\d/.test(x))&&aa.some(x=>/\d/.test(x))&&rr.length<=3&&aa.length<=3){R=rr;Ad=aa;p+=2;}
    }
    if(R&&Ad){}
    else if(part.removed && nx && nx.added){R=part.value;Ad=nx.value;p++;}
    else if(part.added && nx && nx.removed){Ad=part.value;R=nx.value;p++;}
    if(R && Ad){
      if(touchesCut(ia,ia+R.length)||touchesFinalCut(ib,ib+Ad.length)){ia+=R.length;ib+=Ad.length;continue;}
      const ns=numStyleFromEdit(R,Ad,A[startA-1],knownAfter);
      if(ns){if(ns.dotted)numStyles.dotted++;if(ns.after&&!numStyles.after.includes(ns.after))numStyles.after.push(ns.after);}
      // כמה מילים סמוכות שתוקנו יחד ("בטבעה ובטבעה") נלמדות מילה מילה, ולא כצירוף אחד שלא יחזור
      const wordwise=R.length===Ad.length&&R.length>1&&R.some((x,k)=>x!==Ad[k]&&looksLikeSpellFix(x,Ad[k]));
      if(R.length<=3 && Ad.length<=3 && !wordwise) addPair(R.join(' '),Ad.join(' '),startA,R.length);
      else if(R.length===Ad.length && R.length<=8){
        // ניסוח מחדש של קטע באותו אורך הוא לא תיקון כתיב: מזווגים מילה למילה רק מילים שדומות זו לזו, ולא מילים קצרות (לך, לי, את)
        for(let k=0;k<R.length;k++) if(R[k]!==Ad[k]&&looksLikeSpellFix(R[k],Ad[k])) addPair(R[k],Ad[k],startA+k,1);
      }
      ia+=R.length; ib+=Ad.length;
    }else if(part.removed){ia+=part.count;}
    else {ib+=part.count;}
  }
  // כללים קיימים: אושרו (תוקנו שוב) או הופיעו ונשארו כמו שהם.
  // גם לתיקון חדש סופרים כמה פעמים אותה מילה נשארה במסמך הזה, כדי שתיקון חד-פעמי של מילה נפוצה לא יסומן בכל מקום.
  // וכך גם לכל הקשר: אם המילה הופיעה באותו הקשר ונשארה, ההקשר נחלש.
  const fixed={}, kept={}, ctxFixed={}, ctxKept={};
  const byFirst=new Map(), seen=new Map();
  const track=(wrong,right,ctxKeys)=>{
    const k=ruleKey(wrong,right);
    if(seen.has(k)){ctxKeys.forEach(c=>seen.get(k).ck.add(c));return;}
    const item={k,t:wrong.split(' '),ck:new Set(ctxKeys)};
    seen.set(k,item);
    if(!byFirst.has(item.t[0]))byFirst.set(item.t[0],[]);
    byFirst.get(item.t[0]).push(item);
  };
  rules.forEach(r=>{
    if(r.source==='manual')return;
    const k=ruleKey(r.wrong,r.right);
    if(found.has(k)){fixed[k]=found.get(k).count;ctxFixed[k]={...found.get(k).ctx};}
    track(r.wrong,r.right,Object.keys(r.contexts||{}));
  });
  found.forEach(f=>track(f.wrong,f.right,Object.keys(f.ctx)));
  for(let i=0;i<A.length;i++){
    if(!eqA[i]||cutA.has(i))continue;
    // המילה כמו שהיא, או הבסיס שלה בלי תחילית
    const heads=[[A[i],'']];
    splitsOf(A[i]).forEach(([p,b])=>heads.push([b,p]));
    heads.forEach(([head,pfx])=>{
    const list=byFirst.get(head); if(!list)return;
    list.forEach(({k,t,ck})=>{
      if(pfx&&!prefixOk(pfx,t[0]))return;
      if(!eqA[i])return;
      for(let j=1;j<t.length;j++) if(A[i+j]!==t[j]||!eqA[i+j]||cutA.has(i+j))return;
      kept[k]=(kept[k]||0)+1;
      if(!ck.size)return;
      const before=A.slice(Math.max(0,i-3),i), after=A.slice(i+t.length,i+t.length+3);
      ck.forEach(c=>{if(ctxMatch(c,before,after)){ctxKept[k]=ctxKept[k]||{};ctxKept[k][c]=(ctxKept[k][c]||0)+1;}});
    });
    });
  }
  return {
    candidates:[...found.values()].sort((a,b)=>b.count-a.count),skipped,
    fixed, kept, ctxFixed, ctxKept, numStyles,
    stats:{baseWords:A.length,finalWords:B.length,
      changed:A.length-eqA.filter(Boolean).length}
  };
}

// מיזוג מונים של הקשרים: קיימים + מה שנלמד עכשיו
export function mergeContexts(existing,fixedMap,keptMap){
  const out={};
  Object.entries(existing||{}).forEach(([c,v])=>{out[c]={...v};});
  Object.entries(fixedMap||{}).forEach(([c,n])=>{out[c]=out[c]||{fixed:0,kept:0};out[c].fixed=(out[c].fixed||0)+n;});
  Object.entries(keptMap||{}).forEach(([c,n])=>{if(out[c])out[c].kept=(out[c].kept||0)+n;});
  return out;
}

/* ---------- החלת הכללים הנלמדים על תמליל חדש ---------- */
const MARK_RE=/[⁦⁨][^⁩]*⁩|\uE000[^\uE002]*\uE002/g;
const RANK={auto:2,flag:1,off:0};
// o.isWord: מילון עברי. מילה תקינה לא מסומנת כחשודה רק בגלל כלל כללי: רק כשההקשר שבו תיקנת אותה מופיע שוב
export function makeLearnFn(rules,th=DEFAULT_LEARN,o={}){
  const byWrong=new Map();
  rules.forEach(r=>{
    if(r.source==='manual')return;
    const general=generalAction(r,th);
    const ctx=Object.entries(r.contexts||{}).map(([key,c])=>({key,c,action:ctxAction(c,th),ev:c.mode&&c.mode!=='learn'?99:(c.fixed||0)+(c.kept||0)}));
    if((general==='off'||general==='ctx') && !ctx.some(x=>x.action!=='off'))return;
    // כלל שנשמר עם תחילית ("בירייה רחבה") חל על המילה הבסיסית ועל כל התחיליות שלה
    const nr=normRule(r.wrong,r.right);
    if(!byWrong.has(nr.wrong))byWrong.set(nr.wrong,[]);
    byWrong.get(nr.wrong).push({r,general,ctx,right:nr.right});
  });
  if(!byWrong.size)return null;
  const keys=[...byWrong.keys()].sort((a,b)=>b.length-a.length);
  // גבול מילה: לא אות לפני/אחרי, וגם לא ראשי תיבות כמו עו"ד
  const re=new RegExp('(?<![א-תA-Za-z0-9]|[א-תA-Za-z]["\'״׳])('+PFX_SRC+')('+keys.map(k=>k.split(' ').map(escRe).join('\\s+')).join('|')+')(?![א-תA-Za-z0-9]|["\'״׳][א-תA-Za-z])','g');
  return (s,ls)=>{
    const ranges=[...s.matchAll(MARK_RE)].map(m=>[m.index,m.index+m[0].length]);
    return s.replace(re,(m0,pfx,g,off)=>{
      let m=m0;
      if(ranges.some(([a,b])=>off>=a&&off<b))return m;
      const list=byWrong.get(g.replace(/\s+/g,' ')); if(!list)return m;
      if(pfx&&!prefixOk(pfx,g))return m;
      if(o.isOk&&(o.isOk(m)||o.isOk(g)))return m;   // מילה שסימנת "תקינה"
      const before=tokens(s.slice(Math.max(0,off-120),off)).slice(-5);
      const after=tokens(s.slice(off+m.length,off+m.length+120)).slice(0,5);
      const base=g.replace(/\s+/g,' ');
      // מילה שסימנת "תקינה" רק בהקשר מסוים: שם היא נשארת
      if(o.okCtx&&o.okCtx.some(x=>(x.w===base||x.w===m.replace(/\s+/g,' '))&&ctxMatch(x.k,before,after)))return m;
      const okElsewhere=!!(o.okCtx&&o.okCtx.some(x=>x.w===base||x.w===m.replace(/\s+/g,' ')));
      let best=null;
      const choices=[];
      list.forEach(({r,general,ctx,right})=>{
        // הקשר תואם עם מספיק ראיות קובע; אחרת קובע הכלל הכללי
        const hits=ctx.filter(x=>ctxMatch(x.key,before,after)).sort((a,b)=>b.ev-a.ev||RANK[b.action]-RANK[a.action]);
        if(o.contextV2){
          const d=contextDecision({r,general,hits,knowledge:wordKnowledge(m,o.isWord),th,okElsewhere});
          if(d)choices.push({r,right,...d,score:RANK[d.action]*10+(d.ctx?5:0)+confidence(r)});
          return;
        }
        const h=hits.find(x=>x.ev>=2)||(general==='off'||general==='ctx'?hits[0]:null)||null;
        const action=h?h.action:(general==='ctx'?'off':general);
        if(action==='off')return;
        const score=RANK[action]*10+(h?5:0)+confidence(r);
        if(!best||score>best.score)best={r,right,action,ctx:h?h.key:'',score};
      });
      if(o.contextV2)best=chooseContextCandidate(choices);
      if(o.contextV2&&best?.action==='auto'&&!best.explicit){
        const a=speechWords(m).map(w=>w.word),b=speechWords(pfx+best.right).map(w=>w.word);
        if(changeRisk(a,b).length)best.action='flag';
      }
      if(!best)return m;
      if(!o.contextV2){
      // אותה מילה תקינה בהקשר אחר: מעולם לא מחליפים לבד מחוץ להקשר שנלמד, רק מציעים (מסמנים)
      if(okElsewhere&&!best.ctx&&best.action==='auto'&&best.r.source!=='manual')best.action='flag';
      // מילה קצרה ותקינה (לך, לי, את) לא מסומנת ולא מתוקנת לפי כלל שנלמד אוטומטית, רק לפי כלל שלימדת ידנית
      if(o.isWord&&!/\s/.test(m)&&m.length<=3&&o.isWord(m)===true&&best.r.source!=='manual'&&best.r.mode!=='always'&&!(best.ctx&&best.r.contexts&&best.r.contexts[best.ctx]&&best.r.contexts[best.ctx].mode==='always'))return m;
      if(best.action==='flag'&&!best.ctx&&o.isWord&&!/\s/.test(m)&&o.isWord(m)===true)return m;
      // מילה שאינה בעברית בכלל (מועץ), שתיקנת ומעולם לא השארת: מתקנים כבר מהפעם הראשונה
      if(best.action==='flag'&&o.isWord&&!/\s/.test(m)&&o.isWord(m)===false&&!((best.r.kept||0)>0)&&best.right&&o.isWord(best.right.split(' ')[0])!==false)best.action='auto';
      }
      const tag=best.r.id+(best.ctx?'~'+best.ctx:'');
      if(best.action==='auto'){ls.auto++;return LM_OPEN+'a'+tag+LM_SEP+pfx+best.right+LM_CLOSE;}
      ls.flag++;return LM_OPEN+'f'+tag+LM_SEP+m+LM_CLOSE;
    });
  };
}
