'use client';
import {convertBefore,convertLine,numStylesOf,refWordOf} from './numbers.js';
import {fixWhatsApp,glueLatin} from './spoken.js';
import {AUTO_RULES} from './academy/index.js';
import {keepsRepeat,bigWord,UNIT_AFTER_RE,mixDotted} from './engine.js';
/* כללי הקלדה כלליים, כמו בהגדרות של YB Transcriber:
   רווח כפול, רווח בתחילת פסקה, רווח לפני סימן פיסוק, אות סופית באמצע מילה,
   אות גדולה באנגלית בתחילת משפט, ומספרים (ב-20, 12,500, 20%).
   כל כלל אפשר לכבות בהגדרות. */

export const TYPING_RULES=[
  ['doubleSpace','מחיקת רווח כפול'],
  ['leadingSpace','בלי רווח בתחילת פסקה'],
  ['spaceBeforePunct','מחיקת רווח לפני סימן פיסוק ( , . : ; ! ? )'],
  ['finalLetters','אות סופית באמצע מילה הופכת לרגילה (שלוםם ← שלומם)'],
  ['englishCaps','אות גדולה באנגלית בתחילת משפט, ו-i לבד הופך ל-I'],
  ['repeatComma','מילה שחוזרת ברצף מקבלת פסיקים: כן כן כן ← כן, כן, כן (חוץ מצירופים כמו לאט לאט)'],
  ['spoken','נכון? כאילו וואטסאפ: פסיק לפני "נכון?", "כאילו" בין פסיקים, וואטסאפ ← WhatsApp'],
  ['numbers','מספרים: ב20 או ב- 20 ← ב-20, ‏12500 ← 12,500, ‏20 אחוז ← 20%'],
  ['numberWords','מספרים במילים מ-11 ומעלה הופכים לספרות (חמישים ואחד ← 51, כחמישים אלף ← כ-50,000, חמש אחוז ← 5%)'],
  ['times','שעות: בשעה שש ועשרה ← בשעה 06:10, בשמונה עשרה ועשר ← ב-18:10, ועם סיומת י (בוקר), ע (ערב) או פ: אחדע ← 13:00, שתייםי וחצי ← 02:30, רבע לעשר ← 09:45'],
  ['dates','תאריכים: בראשון לפברואר ← ב-01 לפברואר (החודש נשאר במילה), בראשון לשני עשרים ושש ← ב-01.02.26, ובסיומת ץ: שני לשלישיץ ← 02.03, ‏24ץ ← 24\''],
  ['dialog','דיאלוג: Enter עובר לדובר הקודם (ליאת, לודה, ליאת...). Tab פעמיים (או Shift+Enter) ממשיך את אותו דובר'],
  ['blockNoPunct','אי אפשר לרדת שורה (Enter) אם הפסקה לא נגמרת בסימן פיסוק'],
  ['autoPeriod','במקום לחסום: להוסיף נקודה בסוף הפסקה'],
];
export const DEFAULT_TYPING={...Object.fromEntries(TYPING_RULES.map(([k])=>[k,true])),autoPeriod:false};
// ביטויים שלא יהפכו לשעה בלי סיומת
export const DEFAULT_TIME_EXCEPTIONS=['אחד לאחד','אחת לאחת'];
// styles: צורות מספרים שנלמדו (סעיף 3.3). לא נשמר בתוך typing, יש לו מקום משלו בהגדרות
export const typingOf=settings=>{const t={...DEFAULT_TYPING,...(settings.typing||{})};delete t.styles;t.styles=t.numberWords?numStylesOf(settings):null;t.academy=settings.opts||{};return t;};
// הטקסט של ה-AI לפני המנוע: תאריכים עם חודש במספר ושנה, וצורות המספרים שנלמדו
export const prePassOf=settings=>{const t=typingOf(settings);return (t.dates||t.styles)?{threshold:Infinity,dates:t.dates,monthNames:false,styles:t.styles}:null;};

const SP=/[\s ]/;
const PUNCT=/^[,.:;!?]$/;
const FINAL={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};

// הטקסט מתחילת הפסקה (בלי שם הדובר) ועד הסמן
function paraTextBefore(node,offset){
  let p=node.nodeType===1?node:node.parentNode;
  while(p&&p.nodeName!=='P'&&p.getAttribute&&p.getAttribute('contenteditable')!=='true')p=p.parentNode;
  if(!p)return null;
  const r=document.createRange();r.setStart(p,0);r.setEnd(node,offset);
  const frag=r.cloneContents();frag.querySelectorAll&&frag.querySelectorAll('b.sp').forEach(b=>b.remove());
  return frag.textContent;
}

// מחליף len תווים לפני הסמן בטקסט, כהקלדה (Ctrl+Z מבטל)
export function replaceBeforeCaret(n,o,len,text){
  const sel=getSelection();
  const wr=document.createRange();wr.setStart(n,o-len);wr.setEnd(n,o);
  sel.removeAllRanges();sel.addRange(wr);
  if(!document.execCommand('insertText',false,text)){
    wr.deleteContents();const t=document.createTextNode(text);wr.insertNode(t);
    const c=document.createRange();c.setStartAfter(t);c.collapse(true);
    sel.removeAllRanges();sel.addRange(c);
  }
}

function caret(){
  const sel=getSelection();if(!sel.rangeCount)return null;
  const r=sel.getRangeAt(0);if(!r.collapsed)return null;
  return {n:r.startContainer,o:r.startOffset};
}

/* נקרא ב-keydown לפני ההחלפה האוטומטית. מחזיר true אם המקש טופל ואין להמשיך */
export function typingBeforeKey(e,rules){
  if(e.ctrlKey||e.metaKey||e.altKey)return false;
  const c=caret();if(!c||c.n.nodeType!==3)return false;
  const {n,o}=c;
  if(e.key===' '){
    const before=paraTextBefore(n,o);
    if(rules.leadingSpace&&before!=null&&!/\S/.test(before)){e.preventDefault();return true;}
    if(rules.doubleSpace&&o>0&&SP.test(n.data[o-1])){e.preventDefault();return true;}
    return false;
  }
  if(rules.spaceBeforePunct&&PUNCT.test(e.key)&&o>0&&SP.test(n.data[o-1])){
    let k=o;while(k>0&&SP.test(n.data[k-1]))k--;
    const before=paraTextBefore(n,k);
    if(before!=null&&/\S/.test(before))replaceBeforeCaret(n,o,o-k,'');
  }
  return false;
}

/* נקרא אחרי ההחלפה האוטומטית, כשמסתיימת מילה (רווח, Enter או פיסוק) */
export function typingAfterWord(e,rules,learn){
  const c=caret();if(!c||c.n.nodeType!==3)return;
  const {n,o}=c;
  const before=n.data.slice(0,o);
  const m=before.match(/(^|[\s (])([^\s (]+)$/);if(!m)return;
  let tok=m[2];let out=tok;
  if(rules.finalLetters)out=out.replace(/[ךםןףץ](?=[א-ת])(?![יעפץ]$)/g,ch=>FINAL[ch]); // שתייםי: סיומת שעה, לא טעות
  // כללי האקדמיה ברמת המילה (רווח אחרי פיסוק, סימן כפול). הדלקה: opts, כמו בהעלאת תמליל
  AUTO_RULES.filter(r=>r.id!=='acBrackets'&&rules.academy&&rules.academy[r.id]!==false).forEach(r=>{out=r.fix(out);});
  if(rules.numbers){
    const pm=out.match(/^([והבכלמש]{1,6})(\d[\d,.:]*%?)$/);
    if(pm)out=pm[1]+'-'+pm[2];
  }
  // מספר שהוקלד בספרות נשאר כמו שהוא (טלפון, ת"ז). רק כשאחריו מטבע או יחידה:
  // 5000 שקל ← 5,000 שקל, 100000000 דולר ← 100 מיליון דולר
  if(rules.numbers&&UNIT_AFTER_RE.test(tok)){
    const pre=before.slice(0,o-tok.length);
    const pm=pre.match(/(^|[\s (-])(\d{4,}|\d{1,3}(?:,\d{3})+)([\s ]+)$/);
    if(pm&&pm[2][0]!=='0'){
      const v=+pm[2].replace(/,/g,'');
      const txt=bigWord(v)||v.toLocaleString('en-US');
      if(txt!==pm[2]){replaceBeforeCaret(n,o,tok.length+pm[3].length+pm[2].length,txt+pm[3]+tok);return;}
    }
  }
  if(rules.englishCaps&&/^[a-z]/.test(out)){
    const pre=paraTextBefore(n,o-tok.length);
    if(out==='i'||/^[a-z]+[a-zA-Z'’-]*$/.test(out)&&pre!=null&&/(^|[.?!]["')]?)[\s ]*$/.test(pre))out=out[0].toUpperCase()+out.slice(1);
  }
  // 20 אחוז ← 20%
  if(rules.numbers&&/^אחוז(ים)?$/.test(tok)){
    const pm=before.slice(0,o-tok.length).match(/(\d)[\s ]+$/);
    if(pm){replaceBeforeCaret(n,o,tok.length+pm[0].length-1,'%');return;}
  }
  if(rules.spoken!==false){
    const sp=glueLatin(fixWhatsApp(out)),comma=e&&e.key===' '?',':'';
    if(sp!==out)out=sp;
    if(/^כאילו$/.test(out)){
      const pm=before.slice(0,o-tok.length).match(/([^\s,.?!:;(-])([\s ]+)$/);
      if(pm){replaceBeforeCaret(n,o,tok.length+pm[2].length+1,pm[1]+', כאילו'+comma);return;}
      out='כאילו'+comma;
    }
    if(/^נכון\?$/.test(out)){
      const pm=before.slice(0,o-tok.length).match(/([.!])([\s ]+)$/);
      if(pm&&/[^\s.!?:;,(]/.test(before.slice(0,o-tok.length-pm[0].length).slice(-1)||'')){replaceBeforeCaret(n,o,tok.length+pm[0].length,', נכון?');return;}
    }
  }
  if(out!==tok)replaceBeforeCaret(n,o,tok.length,out);
  // "ב- 20" שהוקלד עם רווח נצמד: ב-20
  if(rules.numbers&&out===tok&&/^[\d"'A-Za-z]/.test(tok)){
    const sm=before.slice(0,o-tok.length).match(/(^|[\s (])([והבכלמש]{1,3})-[\s ]+$/);
    if(sm){const len=before.length-(sm.index+sm[1].length);replaceBeforeCaret(n,o,len,sm[2]+'-'+tok);return;}
  }
  // מיליון 200 ← 1.2 מיליון (גם מליון 250 ← 1.25 מיליון): מאות אלפים אחרי מיליון
  if(rules.numbers&&/^[1-9]\d{2}$/.test(tok)){
    const mm=before.slice(0,o-tok.length).match(/(^|[\s (])(מיליון|מליון)[\s ]+$/);
    if(mm){const len=before.length-(mm.index+mm[1].length);replaceBeforeCaret(n,o,len,'1.'+tok.replace(/0+$/,'')+' מיליון');return;}
  }
  // 2 מיליון 254 ← 2.254 מיליון (המספר שאחרי המיליון מצטרף אליו)
  if(rules.numbers&&/^\d{3}$/.test(tok)){
    const bm=before.slice(0,o-tok.length).match(/(^|[\s (])(\d{1,3})[\s ]+(מיליון|מיליארד)[\s ]+$/);
    if(bm){const len=before.length-(bm.index+bm[1].length);const fr=tok.replace(/0+$/,'');replaceBeforeCaret(n,o,len,bm[2]+(fr?'.'+fr:'')+' '+bm[3]);return;}
  }
  // 2 מיליון ו-200,000 / 2 מיליון 254,000 ← 2.2 / 2.254 מיליון
  if(rules.numbers){
    const tm=tok.match(/^(?:ו-?)?(\d{1,3}),000$/);
    const bm=tm&&before.slice(0,o-tok.length).match(/(^|[\s (])(\d{1,3})[\s ]+מיליון[\s ]+$/);
    if(bm){const len=before.length-(bm.index+bm[1].length);const fr=tm[1].padStart(3,'0').replace(/0+$/,'');replaceBeforeCaret(n,o,len,bm[2]+(fr?'.'+fr:'')+' מיליון');return;}
  }
  // 2.254 מיליון אלף ← 2.254 מיליון (ה"אלף" כבר בתוך המספר)
  if(rules.numbers&&tok==='אלף'){
    const bm=before.slice(0,o-tok.length).match(/(^|[\s (])(\d{1,3}\.\d+)[\s ]+(מיליון|מיליארד)[\s ]+$/);
    if(bm){const len=before.length-(bm.index+bm[1].length);replaceBeforeCaret(n,o,len,bm[2]+' '+bm[3]);return;}
  }
  // 3 מיליון וחצי ← 3.5 מיליון
  if(rules.numbers&&tok==='וחצי'){
    const bm=before.slice(0,o-tok.length).match(/(^|[\s (])(\d+)[\s ]+(מיליון|מיליארד)[\s ]+$/);
    if(bm){const len=before.length-(bm.index+bm[1].length);replaceBeforeCaret(n,o,len,bm[2]+'.5 '+bm[3]);return;}
  }
  // 36 וחצי ← 36.5 (לא אחרי "שעה" או "ב-", שם זו שעה)
  if(rules.numbers&&/^ו(?:חצי|רבע)$/.test(tok)){
    const hm=before.slice(0,o-tok.length).match(/(^|[\s (])(\d+)([\s ]+)$/);
    const pre2=hm?before.slice(0,o-tok.length-hm[2].length-hm[3].length):'';
    if(hm&&/שעה[\s ]*$/.test(pre2)&&+hm[2]<=24){replaceBeforeCaret(n,o,tok.length+hm[3].length+hm[2].length,hm[2].padStart(2,'0')+(tok==='וחצי'?':30':':15'));return;}
    if(hm&&!/(?:שעה|ב-)[\s ]*$/.test(pre2)){replaceBeforeCaret(n,o,tok.length+hm[3].length+hm[2].length,hm[2]+(tok==='וחצי'?'.5':'.25'));return;}
  }
  // שניים נקודה 3 ← 2.3 (חלק במילים וחלק בספרות)
  if((rules.numberWords||rules.numbers)&&out===tok&&/^\d+%?$/.test(tok)){
    const dm=before.match(/(^|[\s (])([^\s (]+[\s ]+נקודה[\s ]+\d+%?)$/);
    if(dm){const t=mixDotted(dm[2].replace(/[\s ]+/g,' ')).replace(/[⁦⁨⁩]/g,'');if(t!==dm[2].replace(/[\s ]+/g,' ')){replaceBeforeCaret(n,o,dm[2].length,t);return;}}
  }
  // כן כן ← כן, כן (המילה הקודמת זהה, ורק רווח ביניהן)
  // תחילית קטועה שחוזרת: ה ה ← ה-, ה-,
  if(rules.repeatComma!==false&&/^[והבכלמש]-?,?$/.test(tok)){
    const L=tok[0];
    const lm=before.slice(0,o-tok.length).match(/(^|[\s (])([והבכלמש])-?,?([\s ])$/);
    if(lm&&lm[2]===L){const len=before.length-(lm.index+lm[1].length);replaceBeforeCaret(n,o,len,L+'-, '+L+'-,');return;}
  }
  if(rules.repeatComma!==false&&out===tok&&/^[א-תA-Za-z]/.test(tok)&&!keepsRepeat(tok)&&tok!=='עשרים'){
    const pre=before.slice(0,o-tok.length);
    const pm=pre.match(/(^|[\s (,])([^\s (,]+)([\s ])$/);
    if(pm&&pm[2]===tok){replaceBeforeCaret(n,o,tok.length+1,', '+tok);return;}
  }
  if(rules.numberWords||rules.times||rules.dates)numbersAtCaret(e,rules);
  if(learn&&rules.styles)learnStyleAtCaret(rules.styles,learn);
}

/* למידה תוך כדי עבודה: כתבת בעצמך מספר קטן בספרות אחרי מילה (סעיף 3, סעיף 3.3),
   אז מעכשיו מספר אחרי המילה הזאת נכתב בספרות. learn(word) מקבל את המילה */
function learnStyleAtCaret(styles,learn){
  const c=caret();if(!c||c.n.nodeType!==3)return;
  const m=c.n.data.slice(0,c.o).match(/(?:^|[\s(\u00a0])([א-ת"'׳״-]{2,})[\s\u00a0]+(?:(?:מספר|מס['׳.]?)[\s\u00a0]+)?(\d{1,2})(\.\d{1,3})*$/);
  if(!m)return;
  if(+m[2]>=11&&!m[3])return;
  const w=refWordOf(m[1],styles.after);
  if(w&&!styles.after.includes(w)&&!(styles.removed||[]).includes(w))learn(w);
}

/* החלת צורות המספרים על כל התמליל הפתוח (אחרי שנלמדה צורה חדשה).
   skip: פסקה לדלג עליה (זו שעובדים בה עכשיו). מחזיר כמה פסקאות השתנו ורשימה לביטול */
export function applyNumStyles(root,styles,skip){
  const undo=[],ps=new Set();
  if(!root||!styles)return {n:0,undo};
  const o={threshold:Infinity,dates:false,styles};
  root.querySelectorAll('p').forEach(p=>{
    if(p===skip)return;
    let ctx='';
    const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT,{acceptNode:t=>t.parentNode.closest('b.sp,span.tm')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
    for(let t=w.nextNode();t;t=w.nextNode()){
      const d=t.data;
      if(/[א-ת]/.test(d)){
        const out=convertLine(d,o,ctx.slice(-80));
        if(out!==d){undo.push([t,d,out]);t.data=out;ps.add(p);}
      }
      ctx+=t.data;
    }
  });
  return {n:ps.size,undo};
}
export function undoNumStyles(undo){
  let n=0;(undo||[]).forEach(([t,d,out])=>{if(t.isConnected&&t.data===out){t.data=d;n++;}});return n;
}

/* כשהסמן עוזב את המקום (חצים, Home/End, לחיצה בעכבר), מספר במילים שהוקלד באמצע טקסט קיים מומר.
   בלי זה הוא היה מחכה למילה הבאה, שבתיקון של טקסט קיים לא מגיעה */
const NAV_KEYS=/^(Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down)|Escape)$/;
export function numbersOnLeave(e,rules){
  if(!(rules.numberWords||rules.times||rules.dates))return;
  if(e.type==='keydown'&&!NAV_KEYS.test(e.key))return;
  const c=caret();if(!c||c.n.nodeType!==3)return;
  const sel=getSelection();if(!sel.isCollapsed)return;
  numbersAtCaret({key:'leave'},rules);
}

// מספרים, שעות ותאריכים במילים. ההחלפה יכולה להיות לפני המילה האחרונה, והסמן נשאר במקומו
function numbersAtCaret(e,rules){
  const c=caret();if(!c||c.n.nodeType!==3)return;
  const {n}=c;let {o}=c;
  // כשעוזבים את המקום, הרווח שהוקלד אחרי המספר לא נחשב
  if(e.key==='leave')while(o>0&&/[\s\u00a0]/.test(n.data[o-1]))o--;
  // רווח באמצע טקסט קיים (תיקון מילה, למשל שש ← ששע): אין המשך מספר, ממירים מיד
  const atEnd=e.key!==' '||/^[\s\u00a0]*[^\s\u00a0]/.test(n.data.slice(o))||!!(n.nextSibling&&/\S/.test(n.nextSibling.textContent||''));
  const r=convertBefore(n.data.slice(0,o),atEnd,{threshold:11,typing:e.key!=='leave',times:rules.times,dates:rules.dates,styles:rules.styles,exceptions:rules.timeExceptions||DEFAULT_TIME_EXCEPTIONS});
  if(!r||n.data.slice(r.start,r.end)===r.text)return;
  // בלי המרת מספרים רגילים, רק שעות ותאריכים
  if(!rules.numberWords&&!/[:.']/.test(r.text)&&!/%$/.test(r.text))return;
  const after=c.o-r.end;
  replaceBeforeCaret(n,r.end,r.end-r.start,r.text);
  const c2=caret();if(!c2||c2.n.nodeType!==3)return;
  const k=Math.min(c2.n.data.length,c2.o+after);
  const cr=document.createRange();cr.setStart(c2.n,k);cr.collapse(true);
  const sel=getSelection();sel.removeAllRanges();sel.addRange(cr);
}

/* בדיקה: פסקאות שלא מסתיימות בסימן פיסוק */
export const END_MARKS=['.','!','?',':',';','...','–','-',')','"',',',']','>'];
export function endsWithMark(text){
  const t=text.replace(/[\s ‎‏]+$/,'');
  if(!t)return true;
  return END_MARKS.some(mk=>t.endsWith(mk));
}

/* תגיות: מה שמכניסים לתמליל בסוגריים. ברירת המחדל לקוחה מההגדרות של YB */
export const DEFAULT_TAGS={
  block:['צוחקים','מדברים יחד - לא ניתן לפענח חד משמעית מה שנאמר','רעשי הליכה','רעשי הליכה - לא ניתן לפענח חד משמעית מה שנאמר',
    'רעשי רקע','דפיקות בדלת','צלצול טלפון','צליל חיוג','נשמעים רחוק ממכשיר ההקלטה - לא ניתן לפענח מה נאמר','רעשים ברקע','אין דיבורים'],
  inline:['בוכה','צוחק','ממלמל','נאנח','משתעל','לוחש','צועק'],
};
export const tagsOf=settings=>({...DEFAULT_TAGS,...(settings.tags||{})});
// מכניס (תגית) במקום הסמן, עם רווחים לפי הצורך.
// תגית כללית (block) בפסקה ריקה, או מיד אחרי שם הדובר, הופכת לשורה נפרדת בלי דובר
export function insertTag(text,block=false){
  const c=caret();if(!c)return false;
  if(block){
    let p=c.n.nodeType===1?c.n:c.n.parentNode;while(p&&p.nodeName!=='P')p=p.parentNode;
    const b=p&&p.querySelector('b.sp');
    const rest=p?p.textContent.slice(b?b.textContent.length:0):'x';
    if(p&&!rest.replace(/[\s\u00a0\u200e\u200f]/g,'')){
      p.textContent='('+text+')';p.classList.add('tagline');
      const sel=getSelection(),r=document.createRange();r.setStart(p.firstChild,p.firstChild.length);r.collapse(true);sel.removeAllRanges();sel.addRange(r);
      return true;
    }
  }
  const prev=c.n.nodeType===3?c.n.data[c.o-1]:'';
  const next=c.n.nodeType===3?c.n.data[c.o]:'';
  const s=(prev&&!SP.test(prev)?' ':'')+'('+text+')'+(next&&!SP.test(next)?' ':'');
  if(!document.execCommand('insertText',false,s)){
    const sel=getSelection();const r=sel.getRangeAt(0);const t=document.createTextNode(s);r.insertNode(t);
    const cr=document.createRange();cr.setStartAfter(t);cr.collapse(true);sel.removeAllRanges();sel.addRange(cr);
  }
  return true;
}
