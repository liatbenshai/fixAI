import {UNITS,TENW,TENS,AMBIG,BIG_RE,NUM_PREFIXES,MONTHS,nv,splitPrefix,parseNum,digitOf,ID_KEY_RE,DIGIT_W} from './hebWords.js';
import {GV,analyzeSpeakers} from './speakerDetect.js';
// eslint-disable
'use strict';
// מנוע התיקון המקורי, הועבר מהעמוד הקודם בלי שינוי בהתנהגות
const escRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// צירוף של כמה מילים: כל רווח (גם קשיח) מתאים לכל רווח
export const escPhrase=s=>String(s).trim().split(/\s+/).map(escRe).join('[\\s\u00a0\u200e\u200f\u2066-\u2069]+');
const escHtml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const TS_RE=/[\(\[]\s*\d{1,2}(?::\d{1,2}){1,2}\s*[\)\]]\s*:?\s*/g;
// סימונים זמניים בטקסט: צהוב (תיקון אוטומטי), אדום (מילה רגישה), סגירה
const MK_OPEN='⁦', MK_KW='⁨', MK_CLOSE='⁩';
const stripMk=s=>s.replace(/[⁦⁨⁩]/g,'');
// הפעלת פונקציה רק על הטקסט שמחוץ לסוגריים עגולים
function outsideParens(s,fn){return s.split(/(\([^()]*\))/).map((seg,i)=>i%2?seg:fn(seg)).join('');}
// הפעלת פונקציה רק על הטקסט שמחוץ לסימונים קיימים
function outsideMarks(s,fn){return s.split(/([⁦⁨][^⁩]*⁩|\uE000[^\uE002]*\uE002)/).map((seg,i)=>i%2?seg:fn(seg)).join('');}
const pad2=n=>String(n).padStart(2,'0');

/* ---------- פרמטרים של הכללים (נקבעים במסך ההגדרות) ----------
   ברירות המחדל זהות בדיוק לכללי הבית, כך שבלי שינוי התוצאה לא משתנה */
const DEFAULT_PARAMS={
  dateSep:'.',        // מפריד בתאריך: . או / או -
  dateYear:2,         // שנה בשתי ספרות (26) או בארבע (2026)
  datePrefixDash:true,// ב-15.09.26 (עם מקף אחרי התחילית)
  timePad:true,       // 03:30 או 3:30
  numMin:10,          // מספרים עד המספר הזה נשארים במילים
  thousands:true,     // פסיק אלפים: 5,000
  ellipsisTo:',',     // מה ייכנס במקום שלוש נקודות
  keepExclaim:false,  // להשאיר סימן קריאה בסוף שורה
  quoteChar:"'",      // סימן לציטוט
  crossText:'(מדברים יחד- לא ניתן לפענח חד משמעית מה שנאמר)',
  unclearText:'[לא ברור]'
};
let RP={...DEFAULT_PARAMS};
const fmtDate=(d,m,y)=>pad2(d)+RP.dateSep+pad2(m)+RP.dateSep+(+RP.dateYear===4?String(y<100?2000+y:y):pad2(y%100));

/* ---------- פסיקים סביב "אה" ---------- */
function fixAh(s){
  s=s.replace(/(?<![א-תa-zA-Z])אה(?=\s+[א-ת])/g,'אה,');
  s=s.replace(/([א-ת])(\s+)אה(?![א-תa-zA-Z])/g,'$1,$2אה');
  return s;
}

/* ---------- מחיקת "אה", "אמ" (מילות היסוס): בישיבות לא משאירים אותן ----------
   mark: מה לשים במקום מה שנמחק (ריק בעיבוד הראשון, סימון בהחלת הכללים) */
const FILLER='(?:אה+|אמ+|אהמ+|אהם|הממ+|אממ+)';
const FILLER_START=new RegExp(`^(\\s*)${FILLER}(?![א-תA-Za-z'"״׳-]|\\s*\\?)(?:\\s*[,…]+|\\.{3})?\\s*`);
const FILLER_MID=new RegExp(`(?:\\s*,)?\\s+${FILLER}(?![א-תA-Za-z'"״׳-]|\\s*\\?)(?:\\s*[,…]+|\\.{3})?(?=\\s|$|[.!:;)])`,'g');
export function dropFillers(s,mark=''){
  let prev;
  do{prev=s;
    s=s.replace(FILLER_START,(m,sp)=>sp+mark);
    s=s.replace(FILLER_MID,mark);
  }while(s!==prev);
  if(!mark)s=s.replace(/^\s*[,.]\s*/,'').replace(/ {2,}/g,' ');
  return s;
}

/* ---------- סיום שורה: נקודה / פסיק / סימן שאלה / -, ---------- */
function endPunct(s){
  let t=s.replace(/\s+$/,'');
  if(!stripMk(t))return t;
  // סימני קריאה לא נכנסים לתמליל: גם באמצע השורה הם הופכים לנקודה (?! הופך ל-?). אפשר להשאיר בהגדרות
  if(!RP.keepExclaim&&/!/.test(t))t=t.replace(/\?!+/g,'?').replace(/!+\?/g,'?').replace(/\.?!+/g,'.').replace(/\.{2}(?!\.)/g,'.');
  const bare=stripMk(t);
  if(/(?:-,|[.,?])$/.test(bare))return t;
  if(RP.keepExclaim && /!$/.test(bare))return t;
  if(/^\([^()]*\)$/.test(bare))return t;            // שורה שכולה הערה בסוגריים, כמו "(מדברים יחד- ...)"
  if(/-$/.test(bare))return t+',';
  if(/[!:;]+$/.test(bare)){
    const q=/\?[!:;]+$/.test(bare);
    return t.replace(/[!:;]+(?=[⁦⁨⁩]*$)/,q?'':'.');
  }
  return t+'.';
}

/* ---------- תיקון גמגום (אות חוזרת) ---------- */
// תחילית במקף לפני מספר במילים היא לא גמגום ולא קטיעה: מ-מאה חמישים ← ממאה חמישים (ואז מ-150)
let _numWordRe=null;
function glueNumPrefix(s){
  if(!_numWordRe){
    const ws=[...Object.keys(UNITS),...Object.keys(TENW),...Object.keys(TENS),'מאה','מאתיים','אלף','אלפיים'].sort((a,b)=>b.length-a.length);
    _numWordRe=new RegExp('(^|[\\s(])([והבכלמש]{1,3})-,?\\s*(?=(?:'+ws.join('|')+')(?![א-ת]))','g');
  }
  return s.replace(_numWordRe,'$1$2');
}
function fixStutter(s){
  s=glueNumPrefix(s);
  // תחילית קטועה שחוזרת ("ה ה המשפט", "ה... ה... הבית"): כל אחת "ה-,"
  s=s.replace(/(?<![א-תA-Za-z\d'"״׳.-])([והבכלמש])(?:-|\.{2,}|…)?,?((?:\s+\1(?:-|\.{2,}|…)?,?)+)(?=[\s.?!]|$)/g,(m,L,rest)=>
    Array(rest.trim().split(/\s+/).length+1).fill(L+'-,').join(' '));
  s=s.replace(/([א-ת])-(?:\1-)+/g, m=>m.replace(/-/g,'-, '));
  s=s.replace(/([א-ת])-\1/g, m=>m.replace(/-/g,'-, '));
  // מילה שחוזרת ברצף מקבלת פסיקים: כן כן כן ← כן, כן, כן (חוץ מצירופים כמו "לאט לאט")
  s=s.replace(/(?<![א-תA-Za-z'"״׳\d-])([א-תA-Za-z][א-תA-Za-z'"״׳]*)((?:\s+\1(?![א-תA-Za-z'"״׳\d]))+)/g,(m,w,rest)=>{
    if(KEEP_REPEAT.has(w))return m;
    // "עשרים עשרים ושלוש" היא שנה (2023), לא חזרה
    if(w==='עשרים'&&m.trim().split(/\s+/).length===2)return m;
    return m.trim().split(/\s+/).join(', ');
  });
  return s;
}
export const KEEP_REPEAT=new Set(['לאט','אט','קצת','טיפה','צעד','אחד','אחת','יום','שנה','פעם','מדי','שורה','בית','דף','חדר','בדיוק','כך','ככה','הלוך','סוף','בו','בה']);

/* ---------- קטיעות, מקפים ושלוש נקודות ---------- */
// תחילית לפני מספר או מילה לועזית ("ב- 60", "ה- WhatsApp", "ל-, 20") היא לא קטיעה: נצמדת ("ב-60")
const PFX_NUM=/(^|[\s(\u2066-\u2069])([והבכלמש]{1,4})-,?\s+(?=[\u2066-\u2069]*[\d"'״׳A-Za-z])/g;
function fixCuts(s){
  s=glueNumPrefix(s);
  s=s.replace(/…/g,'...');
  s=s.replace(PFX_NUM,'$1$2-');
  s=s.replace(/\s*\.{2,}/g,RP.ellipsisTo);
  s=outsideParens(s,seg=>seg
    .replace(/([א-תA-Za-z])(?:-{2,}|[—–])(?=[\s,.?!;:⁦⁨⁩]|$)/g,'$1-,')
    .replace(/\s*(?:-{2,}|[—–])\s*/g,' ')
    .replace(/(^|\s)-(?=\s|$)/g,'$1')
    .replace(/([א-ת])-(?=\s|$|[⁦⁨⁩])/g,'$1-,')
    .replace(/([א-ת])-[.!;:?]/g,'$1-,')
  );
  s=s.replace(/-,\s*[,.]/g,'-,').replace(/,\s*,/g,',').replace(/,\s*\./g,'.').replace(/\s+,/g,',')
     .replace(/^\s*[,]\s*/,'').replace(/ {2,}/g,' ');
  return s;
}

/* ---------- מירכאות כפולות ← גרש ---------- */
function fixQuotes(s){
  return s.replace(/[“”„]/g,'"').replace(/(?<![א-תA-Za-z])"|"(?![א-תA-Za-z])/g,RP.quoteChar);
}

/* ================================================================
   תגיות של תוכנת התמלול
   ================================================================ */
const NOTE_CROSS='(מדברים יחד- לא ניתן לפענח חד משמעית מה שנאמר)';
const TAG_CROSS=/[\[(]\s*(?:crosstalk|cross[\s-]talk|overlapping(?: speech)?|speaking simultaneously|מדברים יחד|דיבור חופף)\s*[\])]/i;
const TAG_MAP=[
  [/[\[(]\s*(?:inaudible|unintelligible|unclear|indistinct|לא ברור|לא נשמע|לא שומעים)\s*[\])]/gi, ()=>RP.unclearText],
  [/[\[(]\s*(?:laughter|laughs|laughing|laugh|צחוק)\s*[\])]/gi, g=>g==='f'?'(צוחקת)':'(צוחק)'],
  [/[\[(]\s*(?:crying|cries|sobbing|בכי)\s*[\])]/gi, ()=>'(בוכה)'],
  [/[\[(]\s*(?:sighs?|sighing|אנחה)\s*[\])]/gi, g=>g==='f'?'(נאנחת)':'(נאנח)'],
  [/[\[(]\s*(?:coughs?|coughing|שיעול)\s*[\])]/gi, g=>g==='f'?'(משתעלת)':'(משתעל)'],
  [/[\[(]\s*(?:applause|clapping|מחיאות כפיים)\s*[\])]/gi, ()=>'(מחיאות כפיים)'],
  [/[\[(]\s*(?:music|מוזיקה)\s*[\])]/gi, ()=>'(מוזיקה)'],
  [/[\[(]\s*(?:silence|pause|שקט)\s*[\])]/gi, ()=>'(שקט)']
];
// מחזיר שורות חדשות: "מדברים יחד" יורד לשורה נפרדת, ושאר התגיות מוחלפות באותה שורה
function applyTags(lines,genderOf,st){
  const out=[];
  lines.forEach(l=>{
    const g=genderOf[l.speaker]||'';
    let c=l.content;
    TAG_MAP.forEach(([re,fn])=>{c=c.replace(re,()=>{st.tag++;return fn(g);});});
    const segs=c.split(TAG_CROSS);
    if(segs.length===1){out.push({...l,content:c});return;}
    segs.forEach((seg,i)=>{
      seg=seg.trim().replace(/^[,.]\s*/,'');
      if(i>0){out.push({speaker:null,content:RP.crossText,note:true});st.cross++;}
      if(seg)out.push({speaker:l.speaker,content:seg});
    });
  });
  return out;
}

/* ================================================================
   מספרים
   ================================================================ */
const FORCE_RE=/^(?:אחוז|אחוזים|מיליון|מיליונים|מיליארד|מיליארדים)$/;
export const UNIT_AFTER_RE=/^(?:שקל|שקלים|דולר|יורו|ש"ח|ק"ג|קמ"ש|דונם|דירות|משפחות|תושבים|בתים|מקרים|נפש|תלמידים|חברים|משתתפים|ש"ח|ש״ח|₪|דולר|דולרים|אירו|יורו|איש|אנשים|מטר|מטרים|קילומטר|ק"מ|קילו|גרם|ליטר|יחידות|עובדים|מ"ר|פעם|פעמים|שעות|דקות|ימים|חודשים|שנה|שנים|ילדים|תיקים|לקוחות|\$)(?![א-ת])/;
const TOKEN_RE=/^([⁦⁨⁩"'(]*)([א-ת]+)([^א-ת]*)$/;

function tokenize(s){
  const parts=s.split(/(\s+)/);
  const W=[];for(let i=0;i<parts.length;i+=2)W.push(i);
  const P=W.map(i=>{const m=parts[i].match(TOKEN_RE);return m?{lead:m[1],core:m[2],trail:m[3]}:null;});
  const raw=W.map(i=>parts[i]);
  const kill=k=>{parts[W[k]]='';parts[W[k]-1]='';};
  return {parts,W,P,raw,kill};
}

// דקות אחרי שעה: "ועשרה", "ועשרים וחמש", "וחצי", "ורבע", "עשרים" (בלי ו רק עשרות), אפשר "דקות" אחרי
function minutesAt(P,i,needVav){
  const q=P[i]; if(!q||q.lead)return null;
  let w=q.core,vav=false;
  if(w.startsWith('ו')&&(nv(w.slice(1))||w==='וחצי'||w==='ורבע')){w=w.slice(1);vav=true;}
  if(needVav&&!vav)return null;
  if(w==='חצי')return {min:30,last:i};
  if(w==='רבע')return {min:15,last:i};
  const n=nv(w); if(!n)return null;
  if(!vav && n.t!=='tens')return null;
  const cores=[w];
  for(let b=i+1;b<P.length;b++){
    if(P[b-1].trail)break;
    const x=P[b]; if(!x||x.lead)break;
    cores.push(x.core);
  }
  const r=parseNum(cores); if(!r||r.value<1||r.value>=60)return null;
  let last=i+r.used-1;
  if(!P[last].trail && P[last+1] && !P[last+1].lead && /^(?:דקות|דקה)$/.test(P[last+1].core))last++;
  return {min:r.value,last};
}

const MONTH_YY_RE=new RegExp('(?<![א-ת])([והבלמש]{0,2}-?(?:'+Object.keys(MONTHS).join('|')+'))(⁩?\\s+)(⁦?)(\\d{2})(⁩?)(?![\\d\'׳״"%]|[.,:\\/]\\d|\\s*-\\s*\\d)','g');
// "ח.פ" כפי שמנוע התמלול כותב אותו לפעמים: חפ"י, ח"פי, ח.פ.י, ח.פ. י
const DIGIT_W_RE=Object.keys(DIGIT_W).join('|');
const HPI_RE=/(?<![א-ת])ח\s?[."״]?\s?פ\s?[."״]\s?י\.?(?![א-ת])|(?<![א-ת])ח[."״]פי(?![א-ת])/g;
// מספר שמוקרא ספרה אחרי ספרה: אחרי ת"ז, ח.פ, טלפון וכו' מ-3 ספרות, ובכל מקום מ-5 ספרות ברצף
function convertDigitRuns(s,st){
  const tok=s.split(/(\s+)/);const W=[];for(let i=0;i<tok.length;i+=2)W.push(i);
  const clean=w=>w.replace(/^[⁦⁨⁩"'(]+|[⁦⁨⁩,.;:?!)\-]+$/g,'');
  for(let a=0;a<W.length;a++){
    if(digitOf(clean(tok[W[a]]))==null)continue;
    let b=a,ds='';
    while(b<W.length){const d=digitOf(clean(tok[W[b]]));if(d==null)break;ds+=d;
      if(/[.;:?!)]$/.test(tok[W[b]].replace(/[⁦⁨⁩]+$/,''))){b++;break;}b++;}
    const n=b-a;
    const words=W.slice(a,b).filter(i=>!/^\d+$/.test(clean(tok[i]))).length;
    const before=a>0?clean(tok[W[a-1]]):'';
    const before2=a>1?clean(tok[W[a-2]])+' '+before:before;
    if(words>=1&&(n>=5||(n>=3&&(ID_KEY_RE.test(before)||ID_KEY_RE.test(before2))))){
      const last=tok[W[b-1]];const trail=(last.match(/[,.;:?!)]+[⁩]*$/)||[''])[0];
      tok[W[a]]=MK_OPEN+ds+MK_CLOSE+trail;
      for(let k=a+1;k<b;k++){tok[W[k]]='';tok[W[k]-1]='';}
      st.num++;a=b-1;
    }
  }
  return tok.join('');
}

// המרת מספרים במילים לספרות (כולל שעות)
function convertNumberWords(s,st){
  const {parts,W,P,raw,kill}=tokenize(s);
  for(let a=0;a<W.length;a++){
    const p=P[a]; if(!p)continue;
    // שעות: בשעה / השעה / משעה
    if(/^(?:ב|ה|מ)שעה$/.test(p.core) && !p.trail && a+1<W.length){
      let hour=null,used=0;
      const q=P[a+1];
      const dm=raw[a+1].match(/^(\d{1,2})([^\d:.,]*)$/);
      if(dm){hour=+dm[1];used=1;}
      else if(q && !q.lead){
        const u=nv(q.core);
        if(u && u.t==='u' && !q.trail && P[a+2] && nv(P[a+2].core) && nv(P[a+2].core).t==='ten'){hour=u.v+10;used=2;}
        else if(u && (u.t==='u'||u.t==='ten')){hour=u.v;used=1;}
      }
      if(hour!==null && hour<=24){
        let last=a+used,min=0;
        const lastTrail=(dm&&used===1)?dm[2]:P[last].trail;
        if(!lastTrail){
          const m=minutesAt(P,last+1,false);
          if(m){min=m.min;last=m.last;}
        }
        const trail=(last===a+1&&dm)?dm[2]:P[last].trail;
        parts[W[a+1]]=MK_OPEN+(RP.timePad?pad2(hour):String(hour))+':'+pad2(min)+MK_CLOSE+trail;
        for(let k=a+2;k<=last;k++)kill(k);
        st.time++;a=last;continue;
      }
    }
    const pre=splitPrefix(p.core); if(!pre)continue;
    const cores=[pre.rest];
    for(let b=a+1;b<W.length;b++){
      if(P[b-1].trail)break;
      const q=P[b]; if(!q||q.lead)break;
      cores.push(q.core);
    }
    const r=parseNum(cores); if(!r)continue;
    const lastIdx=a+r.used-1;
    const after=(!P[lastIdx].trail && P[lastIdx+1])?P[lastIdx+1].core:'';
    if(r.value<=RP.numMin && !FORCE_RE.test(after))continue;
    // "בשש ועשרה", "בשמונה עשרה ועשר" -> ב-06:10, ב-18:10
    if(/^(?:ו?[בממל]|עד|ועד)$/.test(pre.prefix) && r.value>=1 && r.value<=24 && !P[lastIdx].trail){
      const m=minutesAt(P,lastIdx+1,true);
      if(m && m.min>=10){
        const h=RP.timePad?pad2(r.value):String(r.value);
        parts[W[a]]=p.lead+MK_OPEN+pre.prefix+'-'+h+':'+pad2(m.min)+MK_CLOSE+P[m.last].trail;
        for(let k=a+1;k<=m.last;k++)kill(k);
        st.time++;a=m.last;continue;
      }
    }
    const txt=(pre.prefix?pre.prefix+'-':'')+r.value;
    parts[W[a]]=p.lead+MK_OPEN+txt+MK_CLOSE+P[lastIdx].trail;
    for(let k=a+1;k<=lastIdx;k++)kill(k);
    st.num++;a=lastIdx;
  }
  return parts.join('');
}

// מספר עגול של מיליונים או מיליארדים נכתב במילה: 100,000,000 ← 100 מיליון, 2,500,000 ← 2.5 מיליון
export function bigWord(n){
  for(const [v,w] of [[1e9,'מיליארד'],[1e6,'מיליון']]){
    if(n<v)continue;
    const q=n/v;if(Math.round(q*10)!==q*10)return null;
    return q===1?w:q.toLocaleString('en-US',{maximumFractionDigits:1})+' '+w;
  }
  return null;
}
// סכום או כמות: הומר ממילים, או שאחריו מטבע/יחידה, או ₪/$ לפניו.
// ספרות בלי יחידה (טלפון, ת"ז, מספר תיק) נשארות כמו שנכתבו
function amountAt(str,off,len){
  if(/⁦(?:[והבכלמש]{1,4}-)?$/.test(str.slice(Math.max(0,off-6),off)))return true;
  const after=str.slice(off+len).replace(/^[⁦⁨⁩\s]+/,'');
  const before=str.slice(Math.max(0,off-3),off);
  return UNIT_AFTER_RE.test(after)||/[₪$]/.test(before)||/^(?:אחוז|אחוזים|%)/.test(after);
}
// "שניים נקודה 3%", "2 נקודה שלוש", "שלוש נקודה 2 מיליון" ← 2.3%, 2.3, 3.2 מיליון (חלק במילים וחלק בספרות)
const numOf=w=>{if(/^\d+$/.test(w))return w;if(w==='אפס')return '0';const n=nv(w);return n&&n.v!=null&&n.v<100?String(n.v):null;};
export function mixDotted(s){
  return s.replace(/(^|[\s(⁦])([א-ת]+|\d+)(⁩?)\s+נקודה\s+(⁦?)(\d+|[א-ת]+)(?![\d.,]|[א-ת])/g,(m,a,x,c1,o2,y)=>{
    let pre='',xw=x;
    if(!/^\d/.test(x)&&!numOf(x)){const sp=splitPrefix(x);if(!sp||!sp.prefix||/ה/.test(sp.prefix)||!numOf(sp.rest))return m;pre=sp.prefix+'-';xw=sp.rest;}
    const xv=numOf(xw),yv=numOf(y);if(xv==null||yv==null)return m;
    if(!/\d/.test(x+y)&&!c1&&!o2)return m; // שתי המילים במילים: מטופל במקום אחר
    const open=(a==='⁦'||c1)?'':MK_OPEN;
    return a+open+pre+xv+'.'+yv+(o2?'':MK_CLOSE);
  });
}
function formatDigits(s,st){
  s=s.replace(/(?<![\d.,:\/])(?<!\d-)(\d{1,3}(?:,\d{3}){2,}|\d{7,})(?![\d]|[.,:\/]\d|-\d)/g,(m,d,off,str)=>{
    if(!d.includes(',')&&!amountAt(str,off,d.length))return m;
    const w=bigWord(+d.replace(/,/g,''));if(!w)return m;st.comma++;return w;
  });
  s=mixDotted(s); // אחרי המיליונים: תשע נקודה 6,000,000 ← 9.6 מיליון
  // 3 מיליון וחצי ← 3.5 מיליון, שתיים וחצי מיליון ← 2.5 מיליון
  s=s.replace(/(^|[\s(⁦])(\d+)(⁩?)\s+(מיליון|מיליארד)(⁩?)\s+וחצי(?![א-ת])/g,(m,a,d,c,w,c2)=>a+d+'.5'+c+' '+w+c2);
  s=s.replace(/(^|[\s(⁦])([א-ת]+|\d+)(⁩?)\s+וחצי\s+(מיליון|מיליארד)(?![א-ת])/g,(m,a,x,c,w)=>{const v=numOf(x);return v==null?m:a+MK_OPEN+v+'.5 '+w+MK_CLOSE+c;});
  s=s.replace(/(?<![\d.,:\/])(?<!\d-)[⁦⁩]?(19|20)[⁦⁩]? [⁦⁩]?(\d{2})[⁦⁩]?(?!\d|[.,:\/]\d|-\d)/g,(m,a,b,off,str)=>{
    // "עשרים עשרים ושלוש" ← 2023, אבל לא לפני יחידה ("20 20 שקל") או שם רבים ("אנשים")
    if(/[⁦⁩]/.test(m)){const nx=(str.slice(off+m.length).match(/^\s+([א-ת"״]+)/)||[])[1]||'';if(UNIT_AFTER_RE.test(nx)||/(?:ים|ות)$/.test(nx)&&!/^(?:עד|עם)/.test(nx))return m;}
    st.year++;return MK_OPEN+a+b+MK_CLOSE;});
  // חודש בשם ואחריו שנה בשתי ספרות: ספטמבר 23 ← ספטמבר 23'
  s=s.replace(MONTH_YY_RE,(m,mo,sp,o,d,c)=>{st.year++;return mo+sp+(o||MK_OPEN)+d+"'"+(c||MK_CLOSE);});
  s=s.replace(/(?<![\d.,:\/])(?<!\d-)(\d{4,7})(?!\d|[.,:\/]\d|-\d)/g,(m,d,off,str)=>{
    if(d[0]==='0')return m;
    const n=+d;
    const after=str.slice(off+d.length).replace(/^[⁦⁨⁩\s]+/,'');
    const before=str.slice(Math.max(0,off-3),off);
    const unit=UNIT_AFTER_RE.test(after)||/[₪$]/.test(before);
    if(n>=1900&&n<=2099&&!unit)return m;
    if(!unit&&!amountAt(str,off,d.length))return m;
    if(!RP.thousands)return m;
    st.comma++;return n.toLocaleString('en-US');
  });
  // 36 וחצי ← 36.5, 36 ורבע ← 36.25 (לא בשעה: "בשעה 6 וחצי", "ב-18 וחצי")
  s=s.replace(/(^|[\s(⁦])((?:[והכלמש]-)?)(\d+)(⁩?)\s+ו(חצי|רבע)(?![א-ת])/g,(m,a,p,d,c,f,off,str)=>{
    if(/שעה\s*⁦?$/.test(str.slice(Math.max(0,off-8),off+a.length)))return m;
    return a+p+d+(f==='חצי'?'.5':'.25')+c;
  });
  // מיליון ו-200,000 ← 1.2 מיליון
  s=s.replace(/(^|[\s⁦])מיליון ⁦?ו-(\d{3},000|\d{6})⁩?/g,(m,a,d)=>{const v=+d.replace(/,/g,'');return v%100000===0&&v<1e6?a+(1+v/1e6)+' מיליון':m;});
  s=s.replace(/(\d[\d,.]*)(⁩?)\s+(?:אחוז|אחוזים)(?![א-ת])/g,(m,a,b)=>{st.pct++;return a+b+'%';});
  return s;
}

// ספרות עד 10 שעומדות לבד ("5 ילדים") מסומנות לבדיקה ידנית
function markSmallDigits(s,st){
  return outsideMarks(s,seg=>seg.replace(/(?<![\d.,:\/])(?<!\d-)(\d{1,2})(?![\d.,:\/%]|-\d)(?!\s*(?:מיליון|מיליונים|מיליארד|מיליארדים|אחוז|אחוזים)(?![א-ת]))/g,(m,d)=>{
    if(+d>RP.numMin)return m;
    st.small++;return MK_OPEN+d+MK_CLOSE;
  }));
}

/* ================================================================
   תאריכים
   ================================================================ */
const MONTH_RE=new RegExp('^(?:ב|ל)?('+Object.keys(MONTHS).join('|')+')$');
const ORD={'ראשון':1,'שני':2,'שלישי':3,'רביעי':4,'חמישי':5,'שישי':6,'שביעי':7,'שמיני':8,'תשיעי':9,'עשירי':10};
const ORD_PREFIXES=['','ה','ב','מה','ל','עד','וב','וה','ומה','בה','לה'];
const yy=y=>pad2(y%100);
let _yearInput='';
function defaultYear(){
  const v=(_yearInput||'').replace(/\D/g,'');
  if(v.length===2)return 2000+(+v);
  if(v.length===4)return +v;
  return new Date().getFullYear();
}
function convertDates(s,st){
  // תאריך בספרות: 15/9/2026, 15.9.26, 1-8-2026
  // אחרי מספר ("129 9.9.25") זה לא תאריך אלא המשך של המספר
  s=s.replace(/(?<![\d.\/])(?<!\d[⁩]?\s[⁦]?)(\d{1,2})([.\/-])(\d{1,2})\2(\d{4}|\d{2})(?![\d\/]|\.\d)/g,(m,d,sep,mo,y)=>{
    if(+d<1||+d>31||+mo<1||+mo>12)return m;
    const out=fmtDate(+d,+mo,+y);
    if(out===m)return m;
    st.date++;return MK_OPEN+out+MK_CLOSE;
  });
  // תאריך במילים: "בחמישה עשר בספטמבר", "ה-15 באוגוסט 2026", "בשני במאי"
  const {parts,W,P,raw,kill}=tokenize(s);
  const defY=defaultYear();
  for(let m=1;m<W.length;m++){
    const p=P[m]; if(!p||p.lead)continue;
    const mm=p.core.match(MONTH_RE); if(!mm)continue;
    // מאי לבד יכול להיות גם מילה רגילה, אז דורשים יום לפניו
    let day=null,pfx='',start=m-1;
    const rd=raw[m-1].match(/^([⁦⁩]*)(?:([א-ת]{1,3})-)?(\d{1,2})⁩?$/);
    if(rd){day=+rd[3];pfx=rd[2]||'';}
    else{
      for(let len=3;len>=1&&day===null;len--){
        const j=m-len; if(j<0)continue;
        let ok=true;
        for(let k=j;k<m;k++){if(!P[k]||P[k].trail||(k>j&&P[k].lead)||P[k].lead){ok=false;break;}}
        if(!ok)continue;
        if(len===1){
          const c=P[j].core;
          for(const op of ORD_PREFIXES){
            if(c.startsWith(op) && ORD[c.slice(op.length)]){day=ORD[c.slice(op.length)];pfx=op;start=j;break;}
          }
          if(day!==null)break;
        }
        const pre=splitPrefix(P[j].core); if(!pre)continue;
        const cores=[pre.rest];for(let k=j+1;k<m;k++)cores.push(P[k].core);
        const r=parseNum(cores);
        if(r && r.used===len && r.value>=1 && r.value<=31){day=r.value;pfx=pre.prefix;start=j;}
      }
    }
    if(day===null||day<1||day>31)continue;
    // שנה אחרי החודש (לא חובה)
    let year=null,end=m,trail=p.trail;
    if(!p.trail && m+1<W.length){
      const ry=raw[m+1].match(/^(?:ב|של|שנת|-)?(\d{4}|\d{2})([^\d]*)$/);
      if(ry && (ry[1].length===4?(+ry[1]>=1900&&+ry[1]<=2099):true)){year=ry[1].length===2?2000+(+ry[1]):+ry[1];end=m+1;trail=ry[2];}
      else if(P[m+1] && !P[m+1].lead){
        const pre=splitPrefix(P[m+1].core);
        if(pre && (pre.prefix===''||pre.prefix==='ב')){
          const cores=[pre.rest];
          for(let k=m+2;k<W.length&&k<m+6;k++){if(P[k-1].trail||!P[k]||P[k].lead)break;cores.push(P[k].core);}
          const r=parseNum(cores);
          if(r && r.value>=1900 && r.value<=2099){year=r.value;end=m+r.used;trail=P[end].trail;}
        }
      }
    }
    // החודש נאמר בשמו: הוא נשאר במילה, כמו שנאמר (ב-01 לפברואר), ורק היום והשנה בספרות
    const out=(pfx?pfx+(RP.datePrefixDash?'-':''):'')+pad2(day)+' '+p.core+(year!==null?' '+year:'');
    const lead=(P[start]&&P[start].lead)||'';
    parts[W[start]]=lead+MK_OPEN+out+MK_CLOSE+trail;
    for(let k=start+1;k<=end;k++)kill(k);
    st.date++;m=end;
  }
  return parts.join('');
}

/* ---------- מילים רגישות ---------- */
// ברירת המחדל ריקה: מילים רגישות הן אופציה, מי שרוצה ממלאת ברשימה בהגדרות
const DEFAULT_KW='';
export const OLD_DEFAULT_KW='לא הסכמתי, הסכמתי, לא חתמתי, חתמתי, הבטחתי, איימתי, שילמתי, קיבלתי, העברתי, אף פעם, בחיים לא, לא אמרתי, לא הייתי, מכחיש, מכחישה, שקל, שקלים, ש"ח, דולר, דולרים';
function markKeywords(s,list,st){
  if(!list.length)return s;
  const re=new RegExp('(?<![א-תA-Za-z])('+list.map(escRe).join('|')+')(?![א-תA-Za-z])','g');
  return outsideMarks(s,seg=>seg.replace(re,m=>{st.kw++;return MK_KW+m+MK_CLOSE;}));
}
function kwList(text){
  return [...new Set((text||'').split(/[,\n]/).map(x=>x.trim()).filter(Boolean))].sort((a,b)=>b.length-a.length);
}

/* ---------- זיהוי שיבושי שפה + הצעת תעתיק ---------- */
const ODD_SCRIPT=/[Ͱ-ϿЀ-ӿ؀-ۿ぀-ヿ㐀-鿿가-힯]/;
export function isForeignGlitch(tok){
  if(ODD_SCRIPT.test(tok))return true;
  // מילה לועזית אחרי אותיות שימוש (ה-Agent, ב-WhatsApp, ל-all, וה-Challenges) תקינה
  const t=tok.replace(/^[^א-תA-Za-z]+|[^א-תA-Za-z0-9]+$/g,'');
  if(/^[והבכלמש]{1,4}[-־–]?[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ0-9'’.&+-]*$/.test(t))return false;
  return /[א-ת]/.test(tok) && /[A-Za-zÀ-ɏ]/.test(tok);
}
const TR_MULTI=[['sh','ש'],['ch','ח'],['kh','ח'],['tz','צ'],['ts','צ'],['th','ת'],['ph','פ'],['zh',"ז'"]];
const TR_ONE={b:'ב',c:'ק',d:'ד',f:'פ',g:'ג',h:'ה',j:"ג'",k:'ק',l:'ל',m:'מ',n:'נ',p:'פ',q:'ק',r:'ר',s:'ס',t:'ת',v:'ו',w:'ו',x:'קס',y:'י',z:'ז'};
const TR_FINAL={'מ':'ם','נ':'ן','כ':'ך','פ':'ף','צ':'ץ'};
// הצעה בלבד, רק למילה שמערבבת עברית ולטינית: "מיtar" ← "מיתר"
function suggestHebrew(tok){
  if(ODD_SCRIPT.test(tok)||!/[א-ת]/.test(tok)||!/[A-Za-z]/.test(tok))return '';
  let out='',i=0;
  const s=tok.toLowerCase().replace(/[^a-zא-ת'"]/g,'');
  while(i<s.length){
    const ch=s[i];
    if(/[א-ת'"]/.test(ch)){out+=ch;i++;continue;}
    const atStart=out==='';
    const di=TR_MULTI.find(([k])=>s.startsWith(k,i));
    if(di){out+=di[1];i+=2;continue;}
    if('aeiou'.includes(ch)){
      let run='';while(i<s.length&&'aeiou'.includes(s[i])){run+=s[i];i++;}
      const v=run[run.length-1];
      if(atStart)out+=(v==='a'||v==='e')?'א':(v==='i'?'אי':'או');
      else if(v==='i')out+='י';
      else if(v==='o'||v==='u')out+='ו';
      continue;
    }
    out+=TR_ONE[ch]||'';i++;
  }
  out=out.replace(/(.)(?=$)/,c=>TR_FINAL[c]||c).replace(/(.)(?=['"]$)/,c=>c);
  return out;
}
function tsSeconds(line){
  const m=line.match(/[\(\[]\s*(\d{1,2}(?::\d{1,2}){1,2})\s*[\)\]]/);
  if(!m)return null;
  return m[1].split(':').reduce((a,v)=>a*60+(+v),0);
}
// times: מערך של חותמת זמן לכל שורה במקור (לפי מספר השורה). משמש לסנכרון עם ההקלטה
function parseLines(text,times){
  const out=[];
  text.split('\n').forEach((line,li)=>{
    const clean=line.replace(TS_RE,' ').trim();
    if(!clean)return;
    const m=clean.match(/^([^:]{1,40}?)\s*:(?!\d)\s*(.*)$/);
    const lab=m?m[1].trim():'';
    let o;
    if(m && lab && lab.split(/\s+/).length<=4 && !/[,.?!\[\]()]/.test(lab))o={speaker:lab,content:m[2].trim()};
    else o={speaker:null,content:clean};
    if(times && times[li]!=null)o.t=times[li];
    out.push(o);
  });
  return out;
}

/* ================================================================
   הרצת התיקון: אותו סדר בדיוק כמו runFix בעמוד המקורי.
   נקודה אחת חדשה: אחרי סיום השורה ולפני המילים הרגישות
   נשמר "בסיס" (מה שהכללים הקבועים עשו) ואז מוחלים הכללים הנלמדים.
   ================================================================ */
// סימון של כלל נלמד:  סוג+מזהה  טקסט 
const LM_OPEN='', LM_SEP='', LM_CLOSE='';
const stripAll=s=>s.replace(/[^]*/g,'').replace(//g,'').replace(/[⁦⁨⁩]/g,'');

function runPipeline(raw,cfg){
  const opts=cfg.opts||{};
  const on=id=>opts[id]!==false;
  _yearInput=cfg.year||'';
  RP={...DEFAULT_PARAMS,...(cfg.params||{})};
  const rep={};
  const add=(k,n=1)=>{if(n)rep[k]=(rep[k]||0)+n;};
  let text=raw;
  const times=raw.split('\n').map(tsSeconds);

  if(on('optTime')){
    const m=text.match(TS_RE);
    if(m){text=text.replace(TS_RE,' ');add('חותמות זמן שהוסרו',m.length);}
  }

  (cfg.alwaysRules||[]).forEach(d=>{
    if(!d.find)return;
    const pattern=d.word?'(^|[\\s,.:;!?"\'()\\[\\]])'+escPhrase(d.find)+'(?=$|[\\s,.:;!?"\'()\\[\\]])':escPhrase(d.find);
    const re=new RegExp(pattern,'g');
    let n=0;
    text=text.replace(re,(mt,pre)=>{n++;return d.word?(pre||'')+MK_OPEN+d.replace+MK_CLOSE:MK_OPEN+d.replace+MK_CLOSE;});
    add('תיקוני מילון קבוע',n);
  });

  const map=cfg.speakerMap||{};
  let mappedN=0;
  let lines=parseLines(text,times).map(l=>{
    if(l.speaker && map[l.speaker]){if(map[l.speaker]!==l.speaker)mappedN++;l.speaker=map[l.speaker];}
    return l;
  });
  add('שורות עם שם דובר שהוחלף',mappedN);

  let merged=[];
  if(on('optMerge')){
    lines.forEach(l=>{
      const last=merged[merged.length-1];
      if(last && l.speaker && last.speaker===l.speaker){last.content+=' '+l.content;if(last.t==null)last.t=l.t;}
      else if(last && !l.speaker){last.content+=' '+l.content;if(last.t==null)last.t=l.t;}
      else merged.push({...l});
    });
    add('שורות שאוחדו',lines.length-merged.length);
  }else lines.forEach(l=>merged.push({...l}));

  if(on('optTags')){
    const st={tag:0,cross:0};
    merged=applyTags(merged,cfg.genderMap||{},st);
    add('תגיות שהוחלפו',st.tag);
    add('שורות "מדברים יחד"',st.cross);
  }

  const step=(opt,fn,label)=>{
    if(!on(opt))return;
    let c=0;
    merged.forEach(l=>{if(l.note)return;const b=l.content;l.content=fn(l.content);if(l.content!==b)c++;});
    add(label,c);
  };
  step('optStutter',fixStutter,'שורות עם תיקון גמגום');
  step('optCut',fixCuts,'שורות עם תיקון קטיעות, מקפים ונקודות');
  if(cfg.dropAh)step('optAh',s=>dropFillers(s),'שורות שנמחקו בהן "אה"');
  else step('optAh',fixAh,'שורות עם פסיק סביב "אה"');
  step('optSpace',s=>s
      .replace(/\s{2,}/g,' ')
      .replace(/,{2,}/g,',')
      .replace(/::+/g,':')
      .replace(/([!?])\1+/g,'$1')
      .replace(/\s+([,.:;!?])/g,'$1')
      .replace(HPI_RE,'ח.פ')
      .replace(new RegExp('(?<![א-ת])חפי(?=\\s+(?:\\d|מספר|'+DIGIT_W_RE+'))','g'),'ח.פ')
      .replace(/(?<![א-ת])([א-ת])\s?[."״]\s?([א-ת])\.?(?![א-ת])/g,(m,a,b)=>a==='ח'&&b==='פ'?'ח.פ':m)
      .replace(/(?<![א-ת])([א-ת])\.\s+([א-ת])(?=[\s.,]|$)/g,'$1.$2')
      .replace(/(?<!(?:^|[\s(])[א-ת])([,.;!?])(?=[א-ת])/g,'$1 ')
      .trim(),'שורות עם תיקוני רווחים ופיסוק');

  const st={num:0,time:0,year:0,comma:0,pct:0,date:0,small:0,kw:0};
  merged.forEach(l=>{
    if(l.note)return;
    if(on('optDate'))l.content=convertDates(l.content,st);
    if(on('optNum'))l.content=convertDigitRuns(formatDigits(convertNumberWords(l.content,st),st),st);
    if(on('optSmallNum'))l.content=markSmallDigits(l.content,st);
  });
  add('תאריכים',st.date);
  add('מספרים שהומרו לספרות',st.num);
  add('שעות שהומרו',st.time);
  add('שנים שאוחדו',st.year);
  add('פסיקי אלפים',st.comma);
  add('אחוזים',st.pct);
  add('ספרות עד 10 לבדיקה',st.small);

  step('optQuotes',fixQuotes,'שורות עם מירכאות שהוחלפו בגרש');
  step('optEndPunct',endPunct,'שורות שקיבלו פיסוק בסוף');

  // הבסיס: מה שהכללים הקבועים הפיקו, לפני כל מה שנלמד. מולו נמדדת הלמידה.
  const baseline=merged.map(l=>({...l}));

  if(cfg.learnFn){
    const ls={auto:0,flag:0};
    merged.forEach(l=>{if(!l.note)l.content=cfg.learnFn(l.content,ls);});
    add('תיקונים שנלמדו והוחלו',ls.auto);
    add('חשודים שנלמדו, לבדיקה',ls.flag);
  }
  // פיסוק שנלמד היטב (פסיקים שתיקנת שוב ושוב באותו מקום)
  if(cfg.punctFn){
    let pc=0;
    merged.forEach(l=>{if(l.note)return;const t=cfg.punctFn(l.content);if(t!==l.content){l.content=t;pc++;}});
    add('פיסוק שנלמד',pc);
  }

  if(on('optKw')){
    const list=kwList(cfg.kwText);
    merged.forEach(l=>{if(!l.note)l.content=markKeywords(l.content,list,st);});
    add('מילים רגישות לבדיקה',st.kw);
  }

  const foreign=[];
  if(on('optForeign')){
    merged.forEach((l,li)=>{
      const re=/\S+/g;let m;
      const plain=stripAll(l.content);
      while((m=re.exec(plain))!==null){
        const tok=m[0].replace(/^[,.:;!?'"()\[\]]+|[,.:;!?'"()\[\]]+$/g,'');
        if(!tok||!isForeignGlitch(tok))continue;
        foreign.push({line:li,token:tok,sugg:suggestHebrew(tok),
          ctx:plain.slice(Math.max(0,m.index-35),m.index+m[0].length+35)});
      }
    });
    add('שיבושי שפה שאותרו',foreign.length);
  }
  return {baseline,lines:merged,report:rep,foreign};
}

export {
  TS_RE,MK_OPEN,MK_KW,MK_CLOSE,LM_OPEN,LM_SEP,LM_CLOSE,stripMk,stripAll,escRe,escHtml,outsideMarks,
  parseLines,tsSeconds,analyzeSpeakers,runPipeline,kwList,DEFAULT_KW,NOTE_CROSS,DEFAULT_PARAMS,GV
};
