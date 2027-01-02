import {isWord} from './hebDict.js';
import {UNITS,TENW,TENS} from './hebWords.js';
import {AUTO_RULES} from './academy/index.js';
import {GV,analyzeSpeakers} from './speakerDetect.js';
// eslint-disable
'use strict';
// מנוע התיקון המקורי, הועבר מהעמוד הקודם בלי שינוי בהתנהגות
import {manualMatcher} from './prefix.js';
import {escRe,escPhrase,escHtml,TS_RE,MK_OPEN,MK_KW,MK_CLOSE,stripMk,outsideParens,outsideMarks} from './engineUtil.js';
import {DEFAULT_PARAMS,state} from './engineParams.js';
import {HPI_RE,DIGIT_W_RE,convertDates,convertDigitRuns,formatDigits,convertNumberWords,markSmallDigits} from './engineNumbers.js';
import {convertClockWords} from './clockWords.js';
import {fixSpoken} from './spoken.js';
import {normalizeInterruptedEnding,withoutTerminalCut,outsideExplicitCuts} from './speakerV2/cutFormat.js';
import {splitOverlapLines,explicitOverlapCommas,restoreOverlapCommas,PLAIN_OVERLAP_NOTE} from './speakerV2/overlapFormat.js';
export {bigWord,mixDotted,UNIT_AFTER_RE} from './engineNumbers.js';
export {escPhrase} from './engineUtil.js';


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
  if(!state.RP.keepExclaim&&/!/.test(t))t=t.replace(/\?!+/g,'?').replace(/!+\?/g,'?').replace(/\.?!+/g,'.').replace(/\.{2}(?!\.)/g,'.');
  const bare=stripMk(t);
  if(/(?:-,|[.,?])$/.test(bare))return t;
  if(state.RP.keepExclaim && /!$/.test(bare))return t;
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
  return s.replace(_numWordRe,(m,space,prefix)=>state.verbatim&&m.includes('-,')?m:space+prefix);
}
function fixStutter(s){
  s=glueNumPrefix(s);
  const drop=state.stutterDrop;
  // תחילית קטועה שחוזרת ("ה ה המשפט", "ה... ה... הבית"): כל אחת "ה-,"
  s=s.replace(/(?<![א-תA-Za-z\d'"״׳.-])([והבכלמש])(?:-|\.{2,}|…)?,?((?:\s+\1(?:-|\.{2,}|…)?,?)+)(?=[\s.?!]|$)/g,(m,L,rest)=>
    Array(rest.trim().split(/\s+/).length+1).fill(L+'-,').join(' '));
  s=s.replace(/([א-ת])-(?:\1-)+/g, m=>m.replace(/-/g,'-, '));
  s=s.replace(/([א-ת])-\1/g, m=>m.replace(/-/g,'-, '));
  // אות בודדת שהיא תחילית (ו ה ל ב כ מ ש) לבדה לפני מילה היא קטיעה: אני ו רציתי ← אני ו-, רציתי
  s=s.replace(/(?<![א-תA-Za-z\d'"״׳.\-,])(?<!(?:סעיף|סעיפים|נספח|אות|חלק|פרק|קומה|גוש|חלקה|כיתה|אפשרות|אופציה|מסלול|תוכנית|תכנית|טבלה|תת)\s)([והבכלמש]),?(?=\s+[א-ת])(?!\s+[והבכלמש](?:,|\s|$))/g,(m,L,off,str)=>{
    // רשימת אותיות (א, ב, ג) אינה קטיעה
    const prev=str.slice(0,off).trimEnd();
    if(/(^|\s)[א-ת],?$/.test(prev))return m;
    return L+'-,';
  });
  // מילה שחוזרת ברצף מקבלת פסיקים: כן כן כן ← כן, כן, כן (חוץ מצירופים כמו "לאט לאט")
  s=s.replace(/(?<![א-תA-Za-z'"״׳\d-])([א-תA-Za-z][א-תA-Za-z'"״׳]*)((?:\s+\1(?![א-תA-Za-z'"״׳\d]))+)/g,(m,w,rest)=>{
    if(keepsRepeat(w))return m;
    // "עשרים עשרים ושלוש" היא שנה (2023), לא חזרה
    if(w==='עשרים'&&m.trim().split(/\s+/).length===2)return m;
    return m.trim().split(/\s+/).join(', ');
  });
  // בהגדרה "בלי חלקי גמגום": ל-, לפתור ← לפתור (רק כשהמילה שאחרי מתחילה באותה אות)
  if(drop)s=s.replace(/(^|[\s(])([א-ת])-,\s+(?:\2-,\s+)*(?=\2[א-ת])/g,'$1');
  return s;
}
// חריגים שליאת מוסיפה בהגדרות (settings.repeatKeep): מילים שחוזרות בלי פסיק ביניהן. "מאוד מאוד" נשמר כ"מאוד"
const userKeep=new Set();
export const cleanRepeatWord=t=>{const p=String(t||'').trim().replace(/[\s,]+/g,' ').split(' ').filter(Boolean);return p.length&&p.every(x=>x===p[0])?p[0]:'';};
// הרשימה כולה בהגדרות (settings.repeatKeepAll). בלי הגדרה: ברירת המחדל, ועוד מה שהוסף בגרסה הקודמת (settings.repeatKeep)
export const repeatKeepList=s=>Array.isArray(s&&s.repeatKeepAll)?s.repeatKeepAll:[...new Set([...KEEP_REPEAT,...((s&&s.repeatKeep)||[])])];
export const setRepeatKeep=s=>{inited=true;userKeep.clear();repeatKeepList(s).forEach(x=>{const w=cleanRepeatWord(x);if(w)userKeep.add(w);});};
export const keepsRepeat=w=>userKeep.has(w)||(userKeep.size===0&&!inited&&KEEP_REPEAT.has(w));
let inited=false;
export const KEEP_REPEAT=new Set(['לאט','אט','קצת','טיפה','צעד','אחד','אחת','יום','שנה','פעם','מדי','שורה','בית','דף','חדר','בדיוק','כך','ככה','הלוך','סוף','בו','בה']);

/* ---------- קטיעות, מקפים ושלוש נקודות ---------- */
// תחילית לפני מספר או מילה לועזית ("ב- 60", "ה- WhatsApp", "ל-, 20") היא לא קטיעה: נצמדת ("ב-60")
const PFX_NUM=/(^|[\s(\u2066-\u2069])([והבכלמש]{1,4})-,?\s+(?=[\u2066-\u2069]*[\d"'״׳A-Za-z])/g;
// מילה שלמה לפי המילון (3 אותיות ומעלה): מקף או קו אחריה הוא סימן פיסוק, לא קטיעה. אות בודדת או מילה שלא במילון נשארת קטועה
const completeWord=w=>w.length>=3&&isWord(w)===true;
function fixCuts(s){
  s=glueNumPrefix(s);
  s=s.replace(/…/g,'...');
  s=s.replace(PFX_NUM,(m,space,prefix)=>state.verbatim&&m.includes('-,')?m:space+prefix+'-');
  s=s.replace(/\s*\.{2,}/g,state.RP.ellipsisTo);
  s=outsideParens(s,seg=>seg
    .replace(/([א-תA-Za-z]+)(-{2,}|[—–])(?=[\s,.?!;:⁦⁨⁩]|$)/g,(m,w)=>completeWord(w)?w:w+'-,')
    .replace(/\s*(?:-{2,}|[—–])\s*/g,' ')
    .replace(/(^|\s)-(?=\s|$)/g,'$1')
    .replace(/([א-ת]+)-(?=\s|$|[⁦⁨⁩])/g,(m,w)=>completeWord(w)?w:w+'-,')
    .replace(/([א-ת]+)-([.!;:?])/g,(m,w,p)=>completeWord(w)?w+p:w+'-,')
  );
  s=s.replace(/-,\s*[,.]/g,'-,').replace(/,\s*,/g,',').replace(/,\s*\./g,'.').replace(/\s+,/g,',')
     .replace(/^\s*[,]\s*/,'').replace(/ {2,}/g,' ');
  return s;
}

/* ---------- מירכאות כפולות ← גרש ---------- */
function fixQuotes(s){
  return s.replace(/[“”„]/g,'"').replace(/(?<![א-תA-Za-z])"|"(?![א-תA-Za-z])/g,state.RP.quoteChar);
}

/* ================================================================
   תגיות של תוכנת התמלול
   ================================================================ */
const NOTE_CROSS=PLAIN_OVERLAP_NOTE;
const TAG_MAP=[
  [/[\[(]\s*(?:inaudible|unintelligible|unclear|indistinct|לא ברור|לא נשמע|לא שומעים)\s*[\])]/gi, ()=>state.RP.unclearText],
  [/[\[(]\s*(?:laughter|laughs|laughing|laugh|צחוק)\s*[\])]/gi, g=>g==='f'?'(צוחקת)':'(צוחק)'],
  [/[\[(]\s*(?:crying|cries|sobbing|בכי)\s*[\])]/gi, ()=>'(בוכה)'],
  [/[\[(]\s*(?:sighs?|sighing|אנחה)\s*[\])]/gi, g=>g==='f'?'(נאנחת)':'(נאנח)'],
  [/[\[(]\s*(?:coughs?|coughing|שיעול)\s*[\])]/gi, g=>g==='f'?'(משתעלת)':'(משתעל)'],
  [/[\[(]\s*(?:applause|clapping|מחיאות כפיים)\s*[\])]/gi, ()=>'(מחיאות כפיים)'],
  [/[\[(]\s*(?:music|מוזיקה)\s*[\])]/gi, ()=>'(מוזיקה)'],
  [/[\[(]\s*(?:silence|pause|שקט)\s*[\])]/gi, ()=>'(שקט)']
];
// יתר התגיות מוחלפות באותה שורה. חפיפה כבר פוצלה לפני איחוד פסקאות.
function applyTags(lines,genderOf,st){
  return lines.map(l=>{
    if(l.note)return l;
    const g=genderOf[l.speaker]||'';
    let c=l.content;
    TAG_MAP.forEach(([re,fn])=>{c=c.replace(re,()=>{st.tag++;return fn(g);});});
    return {...l,content:c};
  });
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
  state.yearInput=cfg.year||'';
  state.verbatim=cfg.verbatim===true;
  state.stutterDrop=!state.verbatim&&opts.optStutterKeep===false;
  state.RP={...DEFAULT_PARAMS,...(cfg.params||{})};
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
    const mm=manualMatcher(d.find,d.replace,d.word,escPhrase);
    let n=0;
    text=outsideExplicitCuts(text,part=>part.replace(mm.re,(mt,pre,pfx)=>{
      const out=mm.sub(mt,d.word?pre:'',d.word?pfx:'',t=>MK_OPEN+t+MK_CLOSE);
      if(out==null)return mt;n++;return out;}));
    add('תיקוני מילון קבוע',n);
  });

  const map=cfg.speakerMap||{};
  let mappedN=0;
  let lines=parseLines(text,times).map(l=>{
    if(l.speaker && map[l.speaker]){if(map[l.speaker]!==l.speaker)mappedN++;l.speaker=map[l.speaker];}
    return l;
  });
  add('שורות עם שם דובר שהוחלף',mappedN);

  // הערת חפיפה היא גבול מבני ולא דיבור; אסור לאחד פסקאות דרכה.
  let overlapCount=0;
  if(on('optTags')){
    const split=splitOverlapLines(lines,state.RP.crossText);
    lines=split.lines;overlapCount=split.count;
  }
  let merged=[];
  if(on('optMerge')){
    lines.forEach(l=>{
      const last=merged[merged.length-1];
      if(last&&!last.note&&!l.note && l.speaker && last.speaker===l.speaker){last.content+=' '+l.content;if(last.t==null)last.t=l.t;}
      else if(last&&!last.note&&!l.note && !l.speaker){last.content+=' '+l.content;if(last.t==null)last.t=l.t;}
      else merged.push({...l});
    });
    add('שורות שאוחדו',lines.length-merged.length);
  }else lines.forEach(l=>merged.push({...l}));

  if(on('optTags')){
    const st={tag:0};
    merged=applyTags(merged,cfg.genderMap||{},st);
    add('תגיות שהוחלפו',st.tag);
    add('שורות "מדברים יחד"',overlapCount);
  }

  if(on('optCut')&&on('optTags')){
    let count=0;
    merged.forEach((l,i)=>{
      if(!l.speaker||!merged[i+1]?.note)return;
      const next=normalizeInterruptedEnding(l.content);
      if(next!==l.content){l.content=next;count++;}
    });
    add('סימון קטיעה לפני חפיפה',count);
  }
  const interruptedCommas=explicitOverlapCommas(merged,state.RP);
  const step=(opt,fn,label)=>{
    if(!on(opt))return;
    let c=0;
    merged.forEach(l=>{if(l.note)return;const b=l.content;l.content=fn(l.content);if(l.content!==b)c++;});
    add(label,c);
  };
  step('optStutter',fixStutter,'שורות עם תיקון גמגום');
  step('optCut',fixCuts,'שורות עם תיקון קטיעות, מקפים ונקודות');
  if(cfg.dropAh&&!state.verbatim)step('optAh',s=>dropFillers(s),'שורות שנמחקו בהן "אה"');
  else step('optAh',fixAh,'שורות עם פסיק סביב "אה"');
  step('optSpoken',fixSpoken,'שורות עם "נכון?", "כאילו" או WhatsApp');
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
    if(on('optNum'))l.content=convertDigitRuns(formatDigits(convertNumberWords(convertClockWords(l.content,st),st),st),st);
    if(on('optSmallNum'))l.content=markSmallDigits(l.content,st);
  });
  add('תאריכים',st.date);
  add('מספרים שהומרו לספרות',st.num);
  add('שעות שהומרו',st.time);
  add('שנים שאוחדו',st.year);
  add('פסיקי אלפים',st.comma);
  add('אחוזים',st.pct);
  add('ספרות עד 10 לבדיקה',st.small);

  AUTO_RULES.forEach(r=>step(r.id,r.fix,'שורות עם תיקון פיסוק לפי האקדמיה: '+r.label));
  step('optQuotes',fixQuotes,'שורות עם מירכאות שהוחלפו בגרש');
  step('optEndPunct',endPunct,'שורות שקיבלו פיסוק בסוף');

  add('פסיקים שנשמרו לפני חפיפה',restoreOverlapCommas(interruptedCommas));

  // הבסיס: מה שהכללים הקבועים הפיקו, לפני כל מה שנלמד. מולו נמדדת הלמידה.
  const baseline=merged.map(l=>({...l}));

  if(cfg.learnFn){
    const ls={auto:0,flag:0};
    merged.forEach(l=>{if(!l.note)l.content=withoutTerminalCut(l.content,t=>cfg.learnFn(t,ls));});
    add('תיקונים שנלמדו והוחלו',ls.auto);
    add('חשודים שנלמדו, לבדיקה',ls.flag);
  }
  // פיסוק שנלמד היטב (פסיקים שתיקנת שוב ושוב באותו מקום)
  if(cfg.punctFn){
    let pc=0;
    merged.forEach(l=>{if(l.note)return;const t=withoutTerminalCut(l.content,cfg.punctFn);if(t!==l.content){l.content=t;pc++;}});
    add('פיסוק שנלמד',pc);
  }

  add('פסיקים שנשמרו לפני חפיפה',restoreOverlapCommas(interruptedCommas));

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
