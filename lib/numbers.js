import {bigWord,mixDotted,UNIT_AFTER_RE} from './engineNumbers.js';
import {digitOf,ID_KEY_RE} from './hebWords.js';
import {digitDate,DIGIT_DATE_PAIR,DIGIT_DATE_MONTH} from './digitDate.js';
import {clockFrom,clockBlocked,minutesAfter,decimalFrom,DUAL_WORDS,UNIT_NEXT} from './clockWords.js';
/* המרת מספרים, שעות ותאריכים שנכתבו במילים, לפי הכללים של YB Transcriber:
   - מספרים מ-11 ומעלה הופכים לספרות: חמישים ואחד ← 51, כחמישים אלף ← כ-50,000
   - מספר ואחריו "אחוז" הופך לאחוזים: חמש אחוז ← 5%
   - שעה עם סיומת י (בוקר), ע (ערב) או פ (כמו שהיא): אחדע ← 13:00, שתייםי וחצי ← 02:30
     ו"רבע לעשר" ← 09:45, עשרים לאחת ← 12:40
   - תאריך עם סיומת ץ: שני לשלישיץ ← 02.03, 18 לשמיניץ ← 18.08, 24ץ ← 24'
   המרת מספר רגיל מחכה עד שהרצף נגמר (המילה הבאה או סימן פיסוק), כדי ש"חמישים ואחד" לא ייעצר ב-50. */

const UNITS={'אחד':1,'אחת':1,'שניים':2,'שתיים':2,'שנים':2,'שתים':2,'שני':2,'שתי':2,'שלושה':3,'שלוש':3,'ארבעה':4,'ארבע':4,
  'חמישה':5,'חמש':5,'שישה':6,'שש':6,'שבעה':7,'שבע':7,'שמונה':8,'תשעה':9,'תשע':9};
const CONSTRUCT={'שלושת':3,'ארבעת':4,'חמשת':5,'ששת':6,'שבעת':7,'שמונת':8,'תשעת':9,'עשרת':10};
const TENS={'עשרים':20,'שלושים':30,'ארבעים':40,'חמישים':50,'שישים':60,'שבעים':70,'שמונים':80,'תשעים':90};
const TEN={'עשר':10,'עשרה':10};
const OTHER=new Set(['מאה','מאתיים','מאות','אלף','אלפיים','אלפים','מיליון','מיליונים','מליון','מליונים','מיליארד']);
const ORD={'ראשון':1,'ראשונה':1,'שני':2,'שנייה':2,'שניה':2,'שלישי':3,'שלישית':3,'רביעי':4,'רביעית':4,'חמישי':5,'חמישית':5,
  'שישי':6,'שישית':6,'שביעי':7,'שביעית':7,'שמיני':8,'שמינית':8,'תשיעי':9,'תשיעית':9,'עשירי':10,'עשירית':10};
const isNumWord=w=>w in UNITS||w in CONSTRUCT||w in TENS||w in TEN||OTHER.has(w);
// "שנים" היא גם שנים (years) ו"שני/שתי" גם שני (second): נחשבות מספר רק לפני "עשר" או מיליון
const AMBIG=new Set(['שנים','שני','שתי']);

// מילה בתוך רצף: מותר ו בהתחלה (חמישים ואחד)
const core=w=>isNumWord(w)?w:(w[0]==='ו'&&isNumWord(w.slice(1))?w.slice(1):null);

// מחזיר את הערך של רצף מילים, או null
export function parseNum(words){
  const ws=words.map(core);if(ws.some(w=>!w))return null;
  let total=0,cur=0,last=0,any=false,prevVal=false,sawM=false,thAfterM=false;
  for(let i=0;i<ws.length;i++){
    const w=ws[i],nx=ws[i+1];
    // אחרי מספר (חמישים) המילה הבאה צריכה ו (חמישים ואחד). אחרי מאה או אלף לא חייבים
    const isVal=w in UNITS||w in CONSTRUCT||w in TEN||w in TENS||w==='מאה'||w==='מאתיים'||w==='אלפיים';
    if(isVal&&prevVal&&words[i]===w)return null;
    prevVal=isVal&&!(w in CONSTRUCT)&&!['מאה','מאתיים','אלפיים'].includes(w);
    if(w in UNITS||w in CONSTRUCT){
      let v=UNITS[w]??CONSTRUCT[w];
      if(nx&&nx in TEN&&w in UNITS){v+=10;i++;}
      else if(AMBIG.has(w)&&!(nx&&/^מיליו|^מיליארד/.test(nx)))return null;
      cur+=v;last=v;
    }
    else if(w in TEN){cur+=10;last=10;}
    else if(w in TENS){cur+=TENS[w];last=TENS[w];}
    else if(w==='מאה'){cur+=100;last=0;}
    else if(w==='מאתיים'){cur+=200;last=0;}
    else if(w==='מאות'){if(last<3||last>9)return null;cur+=last*99;last=0;}
    else if(w==='אלף'){total+=(cur||1)*1000;cur=0;last=0;if(sawM)thAfterM=true;}
    else if(w==='אלפיים'){total+=2000;if(sawM)thAfterM=true;}
    else if(w==='אלפים'){if(cur<3||cur>10)return null;total+=cur*1000;cur=0;last=0;if(sawM)thAfterM=true;}
    else if(w==='מיליון'||w==='מיליונים'||w==='מליון'||w==='מליונים'){total+=(cur||1)*1e6;cur=0;last=0;sawM=true;thAfterM=false;}
    else if(w==='מיליארד'){total+=(cur||1)*1e9;cur=0;last=0;}
    any=true;
  }
  // "מיליון שלוש מאות" בדיבור = 1.3 מיליון (מאות אלפים), לא 1,000,300
  if(sawM&&!thAfterM&&cur>=100&&cur<1000)cur*=1000;
  return any?total+cur:null;
}
const BIG_SCALE=/^(?:מיליון|מיליונים|מליון|מליונים|מיליארד|מיליארדים)$/;
const fmt=v=>v>=10000||(v>=1000&&!(v>=1900&&v<=2099))?v.toLocaleString('en-US'):String(v);
// 1900-2099: שנה לפי ההקשר (שנת אלפיים, אלפיים עשרים וחמש ← 2025), וכמות עם פסיק (אלפיים שקל ← 2,000)
const YEAR_WORD=/^(?:[והבלמכש]{0,2}-?)?(?:שנת|שנה|שנים)$/;
function fmtCtx(v,run,prevW,nextW){
  if(v<1900||v>2099)return fmt(v);
  const yr=YEAR_WORD.test(prevW||'')||(run.length>1&&!UNIT_AFTER_RE.test(nextW||''));
  return yr?String(v):v.toLocaleString('en-US');
}
const pad=v=>String(v).padStart(2,'0');

// מילה ראשונה עם תחילית (כחמישים, ובשלושים): מחזיר [תחילית, שאר]
function splitPrefix(w,test){
  if(test(w))return ['',w];
  const dm=w.match(/^([והבכלמש]{1,3})-(.+)$/); // מ-מאה, ב-עשרים
  if(dm&&test(dm[2]))return [dm[1],dm[2]];
  for(let k=1;k<=3&&k<w.length;k++){
    if(!/^[והבכלמש]+$/.test(w.slice(0,k)))break;
    if(test(w.slice(k)))return [w.slice(0,k),w.slice(k)];
  }
  return null;
}
const withPrefix=(p,s)=>p?p+'-'+s:s; // צמוד: מ-150 (ליאת, 9.12)
// בתאריכים התחילית צמודה: ב-01.02.26, ב-01 לפברואר
const withPrefixT=(p,s)=>p?p+'-'+s:s;

// ערך של רצף כשהמילה הראשונה יכולה להיות עם תחילית
function parseRun(words){
  const sp=splitPrefix(words[0],w=>isNumWord(w));if(!sp)return null; // גם ה הידיעה: האלף ← ה-1,000, האלף חמש מאות ← ה-1,500 (ליאת, 28.12)
  const v=parseNum([sp[1],...words.slice(1)]);
  return v==null?null:{prefix:sp[0],v};
}

/* ---------- שעות ---------- */
const SUF=/[יעפ]$/;
function hourWord(w){ // שעה 1..12 במילים או בספרות
  if(/^\d{1,2}$/.test(w)){const h=+w;return h>=1&&h<=12?h:null;}
  const v=parseNum(w.split(' '));return v!=null&&v>=1&&v<=12?v:null;
}
function minutesOf(words){ // וחצי, ורבע, חמישים, עשרים וחמש
  if(!words.length)return 0;
  const j=words.join(' ').replace(/^ו/,'');
  if(j==='חצי')return 30;if(j==='רבע')return 15;
  const v=parseNum(words);return v!=null&&v<60?v:null;
}
// מסיר סיומת י/ע/פ ממילה שבלעדיה היא מספר או רבע. מחזיר [מילה, סיומת]
function stripSuf(w){
  if(!SUF.test(w))return null;
  const b=w.slice(0,-1);
  if(isNumWord(b)||b==='רבע'||/^\d{1,2}$/.test(b))return [b,w.slice(-1)];
  // שתייםי, שתים עשרהע
  return null;
}
const shift=(h,s)=>s==='ע'?(h===12?12:h+12):(s==='י'&&h===12?0:h);

const FEM_UNIT=/^(?:אחת|שתיים|שתים|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע)$/;
const NUM_PREFIX_WORDS=['עשרה','עשר','עשרים','שלושים','ארבעים','חמישים','שישים','שבעים','שמונים','תשעים','מאה','מאתיים','דקות','דקה','חצי','רבע'];
const HOUR_WORD=/^(?:ו?[בהמל]?|עד)שעה$/;
const TENS_MIN=/^(?:עשרים|שלושים|ארבעים|חמישים)$/;
// שעה במילים (0..24) ואחריה דקות. afterHour: אחרי "בשעה", ואז כל דקה מתקבלת.
// בלי "בשעה" צריך תחילית ב/מ/ל, ו לפני הדקות ולפחות 10 דקות (בשש ועשרה, בשתיים עשרה וחצי)
function hourMinRun(run,afterHour){
  for(let k=1;k<=3&&k<run.length;k++){
    const h=parseRun(run.slice(0,k));if(!h||h.v>24||h.prefix.includes('ה'))continue;
    const rest=run.slice(k),vav=rest[0][0]==='ו';
    if(!vav&&!(afterHour&&TENS_MIN.test(rest[0])))continue;
    const m=minutesOf(vav?[rest[0].slice(1),...rest.slice(1)]:rest);
    if(m==null||m<1||m>=60)continue;
    if(!afterHour&&(!/^ו?[במל]$/.test(h.prefix)||m<10))continue;
    return {prefix:h.prefix,text:pad(h.v)+':'+pad(m)};
  }
  return null;
}

// מנסה לפרש רצף מילים כשעה. מחזיר מחרוזת HH:MM או null
export function parseTime(words,exceptions){
  if(!words.length)return null;
  // צורה 1: שעה עם סיומת ואחריה דקות. השעה יכולה להיות שתי מילים (שתים עשרהע)
  for(let k=1;k<=2&&k<=words.length;k++){
    const last=stripSuf(words[k-1]);if(!last)continue;
    const h=hourWord([...words.slice(0,k-1),last[0]].join(' '));if(h==null)continue;
    const m=minutesOf(words.slice(k));if(m==null)continue;
    return pad(shift(h,last[1]))+':'+pad(m);
  }
  // צורה 2: דקות לשעה (רבע לעשר, עשרים לאחת). סיומת על אחת המילים
  const li=words.findIndex((w,i)=>i>0&&w[0]==='ל');
  if(li>0){
    let suf='';
    const mw=words.slice(0,li).map((w,i)=>{if(i===0){const s=stripSuf(w);if(s&&!isNumWord(w)&&w!=='רבע'){suf=s[1];return s[0];}}return w;});
    let hw=words.slice(li).join(' ').slice(1);
    const hs=stripSuf(hw.split(' ').pop());
    if(hs&&!isNumWord(hw.split(' ').pop())){suf=hs[1];hw=hw.slice(0,-1);}
    const h=hourWord(hw);
    const m=mw.length===1&&mw[0]==='רבע'?15:minutesOf(mw);
    if(h!=null&&m!=null&&m>0&&m<60){
      const plain=[...mw,'ל'+hw].join(' ');
      if(!suf&&(m%5!==0||m>30||(exceptions||[]).includes(plain)))return null;
      const hh=h===1?12:h-1;
      return pad(shift(hh,suf==='פ'?'':suf))+':'+pad(60-m);
    }
  }
  return null;
}

/* ---------- תאריכים (סיומת ץ) ---------- */
function dayOrMonth(w){
  if(/^\d{1,2}$/.test(w))return +w;
  const ws=w.split(' ');
  if(ws.length===1&&ws[0] in ORD)return ORD[ws[0]];
  const v=parseNum(ws);return v!=null&&v>=1&&v<=31?v:null;
}
// שנה במילים או בספרות: עשרים ושש ← 26, אלפיים עשרים ושש ← 2026, 2026
function yearOf(ws){
  if(ws.length===1&&/^\d{2}(\d{2})?$/.test(ws[0]))return +ws[0];
  const v=parseNum(ws);return v!=null&&(v<100||(v>=1900&&v<=2100))?v:null;
}
/* תאריך עם שם החודש: בראשון לפברואר ← ב-01 לפברואר, עשרים ואחד למאי ← 21 למאי.
   החודש נשאר במילה, רק היום הופך לספרות. לא צריך סיומת */
const MONTHS=['ינואר','פברואר','מרץ','מרס','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר',
  'תשרי','חשוון','חשון','כסלו','טבת','שבט','אדר','ניסן','אייר','סיוון','סיון','תמוז','אלול'];
export function parseMonthName(tokens){
  const last=tokens[tokens.length-1];
  const mm=last&&last.match(/^ל(.+)$/);if(!mm||!MONTHS.includes(mm[1]))return null;
  for(let n=Math.min(4,tokens.length);n>=2;n--){
    const dw=tokens.slice(-n,-1);
    const sp=splitPrefix(dw[0],w=>dayOrMonth([w,...dw.slice(1)].join(' '))!=null);
    if(!sp||sp[0].includes('ה'))continue;
    const d=dayOrMonth([sp[1],...dw.slice(1)].join(' '));
    if(d==null)continue;
    // "ביום שני לפברואר": שני כאן הוא יום בשבוע
    const pv=tokens[tokens.length-n-1];if(pv&&/^[ובל]*יום$/.test(pv)&&!sp[0])return null;
    // יום שכבר כתוב בספרות בלי תחילית נשאר כמו שהוא
    if(!sp[0]&&/^\d+$/.test(sp[1])&&n===2)return null;
    return {n,text:withPrefixT(sp[0],pad(d))+' '+last};
  }
  return null;
}
// tokens: המילים שלפני הסמן, האחרונה מסתיימת ב-ץ. מחזיר {n, text}: כמה מילים מהסוף להחליף ובמה
export function parseDate(tokens){
  const last=tokens[tokens.length-1];
  if(!/ץ$/.test(last))return null;
  const base=last.slice(0,-1);
  const prev=tokens[tokens.length-2];
  if(/^\d{2}$/.test(base)||/^\d{4}$/.test(base)){
    if(prev&&/^\d{1,2}\.\d{1,2}$/.test(prev))return {n:2,text:prev+'.'+base.slice(-2)};
    return {n:1,text:base.slice(-2)+"'"};
  }
  // יום ל-חודש: מחפשים מילה שמתחילה ב-ל
  // מהארוך לקצר: "עשרים ושמונה לחמישי" הוא 28, לא "ושמונה"
  for(let n=Math.min(8,tokens.length);n>=2;n--){
    const ws=[...tokens.slice(-n,-1),base];
    for(let li=1;li<ws.length;li++){
      if(ws[li][0]!=='ל')continue;
      const dw=ws.slice(0,li),mws=[ws[li].slice(1),...ws.slice(li+1)];
      const sp=splitPrefix(dw[0],w=>dayOrMonth([w,...dw.slice(1)].join(' '))!=null);
      if(!sp)continue;
      const d=dayOrMonth([sp[1],...dw.slice(1)].join(' '));if(d==null)continue;
      const m=dayOrMonth(mws.join(' '));
      if(m!=null&&m<=12)return {n,text:withPrefixT(sp[0],pad(d)+'.'+pad(m))};
      // חודש ואחריו שנה: בראשון לשני עשרים ושש ← ב- 01.02.26
      for(let k=1;k<mws.length;k++){
        const m2=dayOrMonth(mws.slice(0,k).join(' '));if(m2==null||m2>12)continue;
        const y=yearOf(mws.slice(k));
        if(y!=null)return {n,text:withPrefixT(sp[0],pad(d)+'.'+pad(m2)+'.'+pad(y%100))};
      }
    }
  }
  const sp=splitPrefix(base,w=>dayOrMonth(w)!=null);
  if(sp)return {n:1,text:withPrefixT(sp[0],pad(dayOrMonth(sp[1])))};
  return null;
}

/* ---------- הרצה על הטקסט שלפני הסמן ---------- */
const numberish=w=>{
  if(core(w)||w==='וחצי'||w==='ורבע'||w==='רבע'||w==='חצי'||/^[בלמ]רבע$/.test(w)||/^(?:לחצות|ל?ה?צהר(?:י)?יים|ל?ה?צהרים|דקות|דקה)$/.test(w))return true;
  if(stripSuf(w))return true;
  if(w[0]==='ל'&&(core(w.slice(1))||stripSuf(w.slice(1))))return true;
  return !!splitPrefix(w,x=>isNumWord(x)||!!stripSuf(x));
};

/* ---------- צורות מספרים שנלמדו ----------
   dotted: "שלוש נקודה שלוש" ← 3.3, "סעיף 3 נקודה שלוש" ← סעיף 3.3, גם 3.3.1
   after: מילים שאחריהן מספר נכתב תמיד בספרות, גם מתחת ל-11 (סעיף חמש ← סעיף 5) */
export const DEFAULT_NUM_STYLES={dotted:true,after:['סעיף']};
export const numStylesOf=settings=>{const s={...DEFAULT_NUM_STYLES,...((settings&&settings.numStyles)||{})};return {...s,after:s.after||[]};};
// הרצף st..endI הוא החלק האחרון. מחפשים לפניו "נקודה" ועוד מספר, אחורה
function dottedAt(W,st,endI){
  const last=parseNum(W.slice(st,endI+1));if(last==null||last>999)return null;
  const segs=[last];let a=st;
  while(a>=2&&W[a-1]==='נקודה'){
    const e=a-2;
    if(/^\d{1,4}(\.\d{1,3})*$/.test(W[e])){segs.unshift(W[e]);a=e;continue;}
    {const tm=W[e].match(/^([והבכלמש]{1,3})-(\d{1,4}(?:\.\d{1,3})*)$/);if(tm){segs.unshift(tm[2]);return {a:e,text:tm[1]+'-'+segs.join('.')};}}
    if(W[e]==='אפס'&&segs.length){segs.unshift(0);a=e;continue;}
    let b=e;while(b>=0&&numberish(W[b]))b--;b++;
    if(b>e)break;
    let r=null,b2=b;
    for(;b2<=e;b2++){r=parseRun(W.slice(b2,e+1));if(r)break;}
    if(!r)break;
    segs.unshift(r.v);a=b2;
    if(r.prefix){return segs.length>1?{a,text:withPrefix(r.prefix,segs.join('.'))}:null;}
  }
  if(segs.length<2)return null;
  // מספר שכבר בספרות עם תחילית: ב- 3 נקודה שלוש
  const pv=W[a-1];
  if(pv==='-'||/^[והבכלמש]{1,3}-$/.test(pv||''))return {a:a-1,text:pv.replace(/-$/,'')+'-'+segs.join('.')};
  return {a,text:segs.join('.')};
}
// מילים שאחריהן בדרך כלל בא מספר. כשנלמדת מילה עם תחילית (בסעיף), נשמרת המילה עצמה
export const REF_WORDS=['סעיף','תקנה','פרק','עמוד','נספח','החלטה','חדר','קומה','שורה','פסקה','תיק','גוש','חלקה','מגרש','בניין','דירה','שלב','סימן','מוצג','תיקון','כביש','קו','שער','טבלה','שקף'];
// למידה אוטומטית רק ממילות הפניה אמיתיות (סעיף, פרק, חדר...). מילה רגילה כמו "ויש" או "אחרי"
// לא נלמדת מהקלדת ספרה אחריה, אחרת כל מספר קטן בתמליל הופך לספרה. מילה אחרת אפשר להוסיף ידנית בהגדרות
export function refWordOf(w,known=[]){
  if(!w||!/^[א-ת"'׳״-]{2,}$/.test(w)||numberish(w))return null;
  for(const k of [...known,...REF_WORDS]){if(w===k)return k;if(w.endsWith(k)&&/^[והבכלמש]{1,3}$/.test(w.slice(0,-k.length)))return k;}
  return null;
}
// מה שנלמד מזוג "לפני/אחרי": R המילים שהיו, Ad מה שכתבת במקומן, prev המילה שלפניהן
export function numStyleFromEdit(R,Ad,prev,known){
  if(!Ad.length||!/^\d{1,4}(\.\d{1,3})*$/.test(Ad[0])||R.length>7)return null;
  const ni=R.indexOf('נקודה');
  const head=ni>0?R.slice(0,ni):R;
  const r=parseRun(head);if(!r)return null;
  const out={};
  if(ni>0&&/\./.test(Ad[0]))out.dotted=true;
  if(!r.prefix&&(r.v<11||out.dotted)){const w=refWordOf(prev,known);if(w)out.after=w;}
  return out.dotted||out.after?out:null;
}
// ניקוי חד-פעמי (cleanV=1): מילים שנלמדו אוטומטית לפני התיקון, כשכל מילה עברית נלמדה, מוסרות.
// נשארות מילות ההפניה הרגילות. מחזיר {numStyles,dropped} או null אם אין מה לנקות
export function cleanLearnedAfter(settings){
  const ns=(settings&&settings.numStyles)||{};
  if(ns.cleanV>=1)return null;
  const cur=numStylesOf(settings);
  const keep=cur.after.filter(w=>REF_WORDS.includes(w)),dropped=cur.after.filter(w=>!REF_WORDS.includes(w));
  return {numStyles:{...ns,after:keep,removed:[...new Set([...(ns.removed||[]),...dropped])],cleanV:1},dropped};
}
// מיזוג מה שנלמד להגדרות. מחזיר {patch, msg} או null אם אין חדש
export function mergeNumStyles(settings,found){
  if(!found||(!found.dotted&&!(found.after||[]).length))return null;
  const cur=numStylesOf(settings);const add=[];
  const after=[...cur.after];
  (found.after||[]).forEach(w=>{if(!after.includes(w)&&!(cur.removed||[]).includes(w)){after.push(w);add.push(w);}});
  const dotted=cur.dotted;
  if(!add.length)return null;
  const parts=[];
  if(add.length)parts.push('מספר אחרי '+add.map(w=>'"'+w+'"').join(', ')+' ייכתב בספרות');
  return {patch:{numStyles:{...(settings.numStyles||{}),dotted,after}},add,msg:'למדתי צורת מספר: '+parts.join(', ')+'.'};
}
function afterWordAt(W,st,list){
  if(!list||!list.length)return false;
  let k=st-1;
  if(/^(מספר|מס'|מס׳|מס\.?)$/.test(W[k])&&k>0)k--;
  const w=W[k];if(!w)return false;
  return list.some(x=>x===w||(w.endsWith(x)&&/^[והבכלמש]{1,3}$/.test(w.slice(0,-x.length))));
}

/* before: הטקסט שלפני הסמן באותו צומת. atEnd: המקש הוא פיסוק או Enter (הרצף נגמר כולל המילה האחרונה).
   מחזיר {start,end,text} להחלפה, או null */
const MONTH_W=new RegExp('(?:^|[\\s (])[והבלמש]{0,2}-?(?:'+MONTHS.slice(0,13).join('|')+')[\\s\u00a0]+$');
export function convertBefore(before,atEnd,opts){
  // שנה: "עשרים עשרים ושלוש" ← 2023 (ו"עשרים עשרים" לבד ← 2020)
  if(opts.dates!==false){
    const ym=before.match(/(^|[\s (\u00a0])([והבכלמש]{0,2})(-?)עשרים[\s\u00a0]+עשרים(?:[\s\u00a0]+(ו[א-ת]+))?$/);
    if(ym){
      const v=ym[4]?parseNum(['עשרים',ym[4]]):(atEnd?20:null);
      if(v!=null&&v>=20&&v<=99){const st=ym.index+ym[1].length;return {start:st,end:before.length,text:(ym[2]?ym[2]+'-':'')+'20'+v};}
    }
  }
  // 20 עשרים ← 2020, ו"20 עשרים ושלוש" ← 2023 (העשרים הראשונה כבר הומרה מיד בהקלדה)
  if(opts.dates!==false&&opts.typing){
    const ym=before.match(/(^|[\s (\u00a0])([והבכלמש]{0,2})(-?)20[\s\u00a0]+עשרים(?:[\s\u00a0]+(ו[א-ת]+))?$/);
    if(ym){
      const v=ym[4]?parseNum(['עשרים',ym[4]]):20;
      if(v!=null&&v>=20&&v<=99){const st=ym.index+ym[1].length;return {start:st,end:before.length,text:(ym[2]?ym[2]+'-':'')+'20'+v};}
    }
  }
  // 25 לתשע ← 08:35 (הדקות כבר הומרו מיד: עשרים וחמש ← 25), כמו עשרים וחמש לתשע
  if(opts.times&&opts.clockWords!==false){
    const cm=before.match(/(^|[\s (\u00a0])(5|10|15|20|25)[\s\u00a0]+(ל[א-ת]+)$/);
    if(cm){
      const wd={5:'חמש',10:'עשרה',15:'רבע',20:'עשרים',25:'עשרים וחמש'}[cm[2]];
      const st=cm.index+cm[1].length,alt=before.slice(0,st)+wd+' '+cm[3];
      const r=convertBefore0(alt,true,opts);
      if(r&&/^\d\d:\d\d$/.test(r.text)&&r.start>=st&&r.end===alt.length)return {start:st,end:before.length,text:r.text};
    }
  }
  // מספר בספרות ואחריו המשך במילים: 100 חמישים ← 150, ‏150 ושלוש ← 153, ‏2,000 וחמש מאות ← 2,500, ‏105 עשרה ← 115
  {
    const mm=before.match(/(^|[\s (\u00a0])([והבכלמש]{0,3}-?)(\d{1,3}(?:,\d{3})*|\d+)[\s\u00a0]+([א-ת]+(?:[\s\u00a0]+[א-ת]+)*)$/);
    if(mm){
      const D=+mm[3].replace(/,/g,''),ws=mm[4].split(/[\s\u00a0]+/);
      const tz=(String(D).match(/0+$/)||[''])[0].length;
      let V=null;
      if(ws.length===1&&/^ו?עשרה?$/.test(ws[0])&&D%10>0&&Math.floor(D/10)%10===0)V=10;
      else if(ws.length===1&&ws[0]==='מאות'&&D>=1000&&D%10>=3&&D%100===D%10&&(D-D%10)%1000===0)V=D%10*99; // 2,005 מאות ← 2,500
      else if(ws.length===1&&/^אלף|^אלפים$/.test(ws[0])&&ws[0].length<=5&&D<1000&&D>0)V=D*999; // 300 אלף ← 300,000
      else{const w0=ws[0].replace(/^ו(?=.)/,'');const v=parseNum(ws)??parseNum([w0,...ws.slice(1)]);if(v!=null&&v>0&&v<10**tz)V=v;}
      if(V!=null&&(D>=100||V===D*999)&&!(D>=1900&&D<=2099&&D%100>0&&!/^ו/.test(ws[0])&&ws[0]!=='מאות')){
        const st=mm.index+mm[1].length;
        return {start:st,end:before.length,text:(mm[2]?mm[2].replace(/-?$/,'-'):'')+fmt(D+V)};
      }
    }
  }
  const r=convertBefore0(before,atEnd,opts);
  // חודש בשם ואחריו שנה בשתי ספרות: ספטמבר 23 ← ספטמבר 23'
  if(r&&opts.dates!==false&&/^\d{2}$/.test(r.text)&&r.end===before.length&&MONTH_W.test(before.slice(0,r.start)))r.text+="'";
  return r;
}
// כללי תאריכים בתוך רצף מילים. מחזיר תוצאה, null (מחכים להמשך הרצף) או undefined (אף כלל לא תפס)
function dateRules(c){
  const {before,atEnd,opts,toks,k0,W,tail,rep,lastW}=c;
  // יום וחודש בספרות: ב-19 ל-11 ← ב-19.11 (לא שעות כמו רבע ל-9, ולא יחס כמו 3 ל-2)
  if(opts.dates&&W.length>=2){
    const mm=lastW.match(DIGIT_DATE_MONTH),dm=mm&&W[W.length-2].match(DIGIT_DATE_PAIR);
    if(dm){
      const out=digitDate(dm[1],dm[2],mm[1],W[W.length-3]||'',opts.next||'');
      if(out)return rep(W.length-2,W.length-1,out);
    }
  }
  // תאריך עם שם חודש (גם "למרץ", שנגמר ב-ץ)
  if(opts.dates&&opts.monthNames!==false){const d=parseMonthName(W);if(d)return rep(W.length-d.n,W.length-1,d.text);}
  // תאריך: מיד כשמסיימים מילה עם ץ
  if(opts.dates&&/ץ$/.test(W[W.length-1])&&!/^ל(מרץ)$/.test(W[W.length-1])){
    const d=parseDate(W);if(d)return rep(W.length-d.n,W.length-1,d.text);
  }
  // יום, חודש במספר ושנה, גם בלי סיומת: בראשון לשני עשרים ושש ← ב- 01.02.26 (כשהרצף נגמר)
  if(opts.dates&&atEnd&&numberish(lastW)){
    const d=parseDate([...W.slice(0,-1),lastW+'ץ']);
    // מספר בספרות לפני: "129 תשע לתשע עשרים וחמש" הוא לא תאריך
    const prevW=W[W.length-d?.n-1];
    if(d&&/\d\.\d+\.\d/.test(d.text)&&!(prevW&&/^[\d.,]+$/.test(prevW)||prevW==='נקודה'))return rep(W.length-d.n,W.length-1,d.text);
  }
  // יום וחודש במילה סידורית, בלי שנה: ה-28 לחמישי ← ה-28.05 (רק עם תחילית או יום בספרות, כדי ש"אחד לשני" יישאר)
  if(opts.dates&&atEnd){
    let mi=W.length-1,mv=null;
    const om=lastW.match(/^ל(.+)$/);
    if(om&&ORD[om[1]]&&ORD[om[1]]<=12)mv=ORD[om[1]];
    else if(lastW==='עשר'&&W.length>2&&/^ל(אחד|שנים)$/.test(W[W.length-2])){mi=W.length-2;mv=W[mi]==='לאחד'?11:12;}
    if(mv){
      for(let a=Math.max(0,mi-3);a<mi;a++){
        const dw=W.slice(a,mi);
        const sp=splitPrefix(dw[0],w=>dayOrMonth([w,...dw.slice(1)].join(' '))!=null);if(!sp)continue;
        const d=dayOrMonth([sp[1],...dw.slice(1)].join(' '));if(d==null||d<1||d>31)continue;
        const prevW=W[a-1];
        if(prevW&&(/^[\d.,]+$/.test(prevW)||prevW==='נקודה'))break;
        if(!sp[0]&&!/^\d/.test(sp[1]))continue;
        return rep(a,W.length-1,withPrefixT(sp[0],pad(d)+'.'+pad(mv)));
      }
    }
  }
  // "בעשרים לשלישי" ואחריו אולי שנה: מחכים לסוף התאריך
  if(opts.dates&&!atEnd&&/^ל/.test(lastW)&&W.length>1&&numberish(W[W.length-2])&&dayOrMonth(lastW.slice(1))!=null)return null;
  return undefined;
}
// מספר שכבר הומר ואחריו המשך, ו"נקודה" שמחכה לחלק העשרוני. אותו סימון תוצאה כמו dateRules
function continuationRules(c){
  const {before,atEnd,opts,toks,k0,W,tail,rep,lastW}=c;
  // מספר שכבר הומר ואחריו המשך שלו: "30 ושתיים" ← 32 (אחרי עצירה באמצע מספר)
  {
    const e=numberish(lastW)?(atEnd?W.length-1:-1):W.length-2;
    if(e>0&&/^ו/.test(W[e])&&core(W[e])){
      let k=e;while(k>0&&/^ו/.test(W[k])&&core(W[k]))k--;
      const km=W[k].match(/^((?:[והבכלמש]{1,3}-)?)(\d{1,3}(?:,\d{3})*)$/);
      if(km){
        const num=+km[2].replace(/,/g,''),rest=parseNum(W.slice(k+1,e+1));
        const place=num%1000===0?1000:num%100===0?100:num<100&&num%10===0?10:0;
        if(rest!=null&&place&&rest<place)return rep(k,e,km[1]+fmt(num+rest));
      }
    }
  }
  // 2.2 מיליון אלף (אחרי "2 מיליון ומאתיים" נוסף "אלף"): האלף כבר בפנים
  if(lastW==='אלף'&&W.length>=3&&/^(?:מיליון|מיליארד)$/.test(W[W.length-2])&&/^\d{1,3}\.\d+$/.test(W[W.length-3]))
    return {start:c.tail[W.length-2].s,end:c.tail[W.length-1].e,text:W[W.length-2]};
  // "ארבע נקודה": מחכים לחלק שאחרי הנקודה (ארבע נקודה שתיים ← 4.2)
  if(lastW==='נקודה'&&W.length>1&&numberish(W[W.length-2]))return null;
  return undefined;
}
// צורות מספרים שנלמדו מהתיקונים (סעיף 3.3, סעיף 5)
function styleRules(c,st,endI){
  const {before,atEnd,opts,toks,k0,W,tail,rep,lastW}=c;
  // צורות מספרים שנלמדו מהתיקונים שלך (סעיף 3.3, סעיף 5)
  const sty=opts.styles;
  if(sty){
    // "129 נקודה תשע לעשרים וחמש": המספר העשרוני נגמר לפני המילה עם ל
    if(sty.dotted!==false){
      const k=W.findIndex((w,i)=>i>st&&i<=endI&&/^ל/.test(w));
      if(k>st){const d=dottedAt(W,st,k-1);if(d&&d.a<st){
        const r=parseRun(W.slice(k,endI+1));
        return r?rep(d.a,endI,d.text+' '+withPrefix(r.prefix,(r.v>=1e6&&bigWord(r.v))||fmt(r.v))):rep(d.a,k-1,d.text);
      }}
    }
    if(sty.dotted!==false){const d=dottedAt(W,st,endI);if(d)return /^אחוז(ים)?$/.test(lastW)&&endI===W.length-2?rep(d.a,W.length-1,d.text+'%'):rep(d.a,endI,d.text);}
    if(st>0&&afterWordAt(W,st,sty.after)){
      const r=parseRun(W.slice(st,endI+1));
      if(r&&!r.prefix)return rep(st,endI,fmt(r.v));
    }
  }
  return undefined;
}
// מספר שמוקרא ספרה אחרי ספרה (ת"ז, ח.פ, טלפון)
function digitRule(c,endI){
  const {before,atEnd,opts,toks,k0,W,tail,rep,lastW}=c;
  // מספר שמוקרא ספרה אחרי ספרה (ת"ז, ח.פ, טלפון): שלוש אחת שתיים ← 312
  {
    // על כל הרצף ולא רק 8 המילים האחרונות: ת"ז היא 9 ספרות
    const off=toks.length-W.length,FW=toks.slice(k0).map(t=>t.w),e=endI+off-k0;
    let a=e;while(a>=0&&digitOf(FW[a])!=null)a--;a++;
    const n=e-a+1;
    const bef=a>0?FW[a-1]:'',bef2=a>1?FW[a-2]+' '+bef:bef;
    if(n>=3&&(n>=5||ID_KEY_RE.test(bef)||ID_KEY_RE.test(bef2))&&FW.slice(a,e+1).some(w=>!/^\d+$/.test(w)))
      return {start:toks[k0+a].s,end:toks[k0+e].e,text:FW.slice(a,e+1).map(digitOf).join('')};
  }
  return undefined;
}
// מנסים מהרצף הארוך לקצר: שעות, מיליונים, חצי ורבע, אחוזים ומספר רגיל
function runRules(c,st,endI){
  const {before,atEnd,opts,toks,k0,W,tail,rep,lastW}=c;
  // 18:00 וחצי ← 18:30, ב-6 וחצי ← ב-6:30 (השעה כפי שהוקלדה), 3 וחצי שעות ← 3.5 שעות
  if(opts.clockWords!==false&&st<=endI){
    const head=before.slice(0,tail[st].s);
    const dm=head.match(/(?:^|[\s(])(?:([במל])-)?(\d{1,2})(:00)?\s+$/);
    const mn=dm?minutesAfter(W.slice(st,endI+1),0):null;
    if(mn&&mn.used===endI-st+1){
      const nextW=endI<W.length-1?W[endI+1]:'';
      const pw=(head.slice(0,head.length-dm[0].length+(/^[\s(]/.test(dm[0])?1:0)).match(/([א-ת]+)\s*$/)||[])[1]||'';
      const s0=tail[st].s-dm[0].replace(/^[\s(]/,'').length;
      const raw=+dm[2],unit=nextW&&UNIT_NEXT.test(nextW)&&!/^(?:מיליון|מיליונים|מיליארד|מיליארדים)$/.test(nextW);
      const isClock=dm[3]||dm[1]||raw<=12||/^(?:ב|ה|מ|ל|ו)?שעה$/.test(pw);
      const hourPw=/^(?:ב|ה|מ|ל|ו)?שעה$/.test(pw);
      if(opts.times&&isClock&&raw<=24&&!unit&&!clockBlocked(pw,nextW))
        return {start:s0,end:tail[endI].e,text:(dm[1]?dm[1]+'-':'')+dm[2]+':'+pad(mn.min)};
      if(!dm[3]&&!hourPw&&(unit||/^(?:בן|בת|גיל|בני|בנות|פי)$/.test(pw)||(!dm[1]&&raw>12))&&(W[st]==='וחצי'||W[st]==='ורבע'))
        return {start:s0,end:tail[endI].e,text:(dm[1]?dm[1]+'-':'')+dm[2]+(W[st]==='וחצי'?'.5':'.25')};
    }
  }
  // שעתיים וחצי ← 2.5 שעות
  if(opts.clockWords!==false&&st>0&&st<=endI&&W[st-1]&&DUAL_WORDS.includes(W[st-1])){
    const d=decimalFrom([W[st-1],...W.slice(st,endI+1)],'',()=>'');
    if(d&&d.used===endI-st+2)return {start:tail[st-1].s,end:tail[endI].e,text:d.text};
  }
  // מנסים מהרצף הארוך לקצר
  for(let a=st;a<=endI;a++){
    const run=W.slice(a,endI+1);
    // 2 מיליון ומאתיים אלף / 2 מיליון מאתיים חמישים וארבעה ← 2.2 / 2.254 מיליון (המספר שאחרי המיליון מצטרף אליו)
    if(a>0&&run.length>=2&&/^\d{1,3}(?:\.\d{1,2})?$/.test(W[a-1])&&/^(?:מיליון|מיליארד)$/.test(run[0])){
      let rest=run.slice(1);const th=rest[rest.length-1]==='אלף';if(th)rest=rest.slice(0,-1);
      if(rest.length&&/^ו./.test(rest[0])&&isNumWord(rest[0].slice(1)))rest=[rest[0].slice(1),...rest.slice(1)];
      const m=rest.length?parseRun(rest):null;
      const dm=W[a-1].match(/^(\d{1,3})\.(\d{1,2})$/); // כבר 2.2 מיליון, ועכשיו "חמישים וארבעה" ← 2.254
      if(dm&&m&&!m.prefix&&!th){
        const f=+dm[2].padEnd(3,'0'),place=f%10?0:f%100?10:100;
        if(place&&m.v>0&&m.v<place)return rep(a-1,endI,dm[1]+'.'+String(f+m.v).padStart(3,'0').replace(/0+$/,'')+' '+run[0]);
      }
      if(m&&!m.prefix&&m.v>=(th?1:100)&&m.v<1000)return rep(a-1,endI,W[a-1]+'.'+String(m.v).padStart(3,'0').replace(/0+$/,'')+' '+run[0]);
    }
    if(opts.times){
      // שש וחצי ← 06:30, חמש ועשרים ← 05:20 (בלי להכריע בוקר או ערב). לפני יחידה זו כמות: שלוש וחצי שעות ← 3.5 שעות
      if(opts.clockWords!==false&&run.length>1){
        const prevW=a>0?W[a-1]:'',nextW=endI<W.length-1?W[endI+1]:'';
        const ck=clockFrom(run);
        if(ck&&ck.used===run.length&&!clockBlocked(prevW,nextW))return rep(a,endI,withPrefix(ck.prefix,ck.text));
        const dc=decimalFrom(run,prevW,n=>/^אחוז/.test(W[a+n]||'')?'':(W[a+n]||''));
        if(dc&&dc.used===run.length)return rep(a,endI,withPrefix(dc.prefix,dc.text));
      }
      // שעה ודקות: "בשעה שש ועשרה" ← בשעה 06:10, "בשמונה עשרה ועשר" ← ב- 18:10
      const hm=hourMinRun(run,a>0&&HOUR_WORD.test(W[a-1]));
      if(hm){
        const e2=(endI<W.length-1&&/^(?:דקות|דקה)$/.test(W[endI+1]))?endI+1:endI;
        return rep(a,e2,withPrefix(hm.prefix,hm.text));
      }
      const sp=splitPrefix(run[0],x=>isNumWord(x)||!!stripSuf(x)||x==='רבע');
      const t=sp&&!sp[0].includes('ה')&&parseTime([sp[1],...run.slice(1)],opts.exceptions);
      if(t)return rep(a,endI,withPrefix(sp[0],t));
    }
    // מיליון ומיליארד: "מיליון" לבד נשאר מילה (חצי מיליון, רבע מיליון, מיליון וחצי),
    // ו"שלושה מיליון" נכתב "3 מיליון", כמו בתמליל שמגיע מה-AI
    const lw=run[run.length-1];
    if(run.length===1&&BIG_SCALE.test(lw.replace(/^[והבכלמש]{1,3}(?=מיליו|מיליא)/,'')))return null; // ומיליון, במיליארד נשארים מילה
    if(BIG_SCALE.test(lw)&&run.length>=2&&(opts.threshold||11)<=1e6){
      const two=run.length===2&&run[0].match(/^([והבכלמש]{0,3}?)(שני|שתי|שניים|שתיים)$/);
      const m=two?{prefix:two[1],v:2}:parseRun(run.slice(0,-1));
      // שלוש נקודה שתיים מיליון ← 3.2 מיליון
      if(m&&!m.prefix&&m.v<10&&a>=2&&W[a-1]==='נקודה'){
        let x=/^\d+$/.test(W[a-2])?{prefix:'',v:+W[a-2]}:null,xa=a-2;
        if(!x){let b=a-2;while(b>0&&numberish(W[b-1]))b--;for(;b<=a-2;b++){x=parseRun(W.slice(b,a-1));if(x){xa=b;break;}}}
        if(x&&!x.prefix?.includes('ה'))return rep(xa,endI,withPrefix(x.prefix,x.v+'.'+m.v+' '+lw));
      }
      if(m&&m.v>=1&&m.v<1000)return rep(a,endI,withPrefix(m.prefix,fmt(m.v)+' '+lw));
      if(m)continue;
    }
    if(run.filter(w=>/^[והבכלמש]{0,3}מילי(?:ון|ארד)/.test(w)).length>1)continue; // מיליון ומיליון: לא מחברים
    // שלושה מיליון וחצי ← 3.5 מיליון
    if(run.length>2&&run[run.length-1]==='וחצי'&&BIG_SCALE.test(run[run.length-2])){
      const t2=run.length===3&&run[0].match(/^([והבכלמש]{0,3}?)(שני|שתי|שניים|שתיים)$/);
      const h=t2?{prefix:t2[1],v:2}:parseRun(run.slice(0,-2));
      if(h&&h.v<1000)return rep(a,endI,withPrefix(h.prefix,h.v+'.5 '+run[run.length-2]));
    }
    // שתיים וחצי מיליון ← 2.5 מיליון
    if(run.length>2&&run[run.length-2]==='וחצי'&&BIG_SCALE.test(run[run.length-1])){
      const t2=run.length===3&&run[0].match(/^([והבכלמש]{0,3}?)(שני|שתי|שניים|שתיים)$/);
      const h=t2?{prefix:t2[1],v:2}:parseRun(run.slice(0,-2));
      if(h&&h.v<1000)return rep(a,endI,withPrefix(h.prefix,h.v+'.5 '+run[run.length-1]));
    }
    // שלושים ושש וחצי ← 36.5 (שעות כבר טופלו למעלה)
    if(run.length>1&&/^ו(?:חצי|רבע)$/.test(run[run.length-1])&&!(a>0&&HOUR_WORD.test(W[a-1]))&&!run.some(w=>/מילי(?:ון|ארד)/.test(w))){
      const h=parseRun(run.slice(0,-1));
      const pc=/^אחוז(ים)?$/.test(lastW)&&endI===W.length-2;
      if(h&&!h.prefix.includes('ב')&&h.v>=(opts.threshold||11))return rep(a,pc?W.length-1:endI,withPrefix(h.prefix,fmt(h.v)+(run[run.length-1]==='וחצי'?'.5':'.25')+(pc?'%':'')));
      if(h)continue;
    }
    const r=parseRun(run);
    if(!r)continue;
    // אחוז
    if(/^אחוז(ים)?$/.test(lastW))return rep(a,W.length-1,withPrefix(r.prefix,r.v+'%'));
    if(r.v>=(opts.threshold||11))return rep(a,endI,withPrefix(r.prefix,(r.v>=1e6&&bigWord(r.v))||fmtCtx(r.v,run,W[a-1],W[endI+1])));
    return null;
  }
  return null;
}

function convertBefore0(before,atEnd,opts){
  const toks=[];const re=/[^\s\u00a0,;:!?()]+/g;let m;
  while((m=re.exec(before)))toks.push({w:m[0],s:m.index,e:m.index+m[0].length});
  if(!toks.length||toks[toks.length-1].e!==before.length)return null;
  // פיסוק בין מילים (פסיק, נקודתיים) מפסיק את הרצף
  let k0=toks.length-1;while(k0>0&&!/[,;:!?()]/.test(before.slice(toks[k0-1].e,toks[k0].s)))k0--;
  const tail=toks.slice(Math.max(k0,toks.length-8));
  const W=tail.map(t=>t.w);
  const rep=(i0,i1,text)=>{
    // "מ- מאה חמישים" ← מ-150: התחילית שלפני נצמדת
    if(i0>0&&/^[והבכלמש]{1,3}-$/.test(W[i0-1])&&/^\d/.test(text))return {start:tail[i0-1].s,end:tail[i1].e,text:W[i0-1]+text};
    return {start:tail[i0].s,end:tail[i1].e,text};
  };

  const lastW=W[W.length-1];
  const c={before,atEnd,opts,toks,k0,W,tail,rep,lastW};
  let x=dateRules(c);if(x!==undefined)return x;
  x=continuationRules(c);if(x!==undefined)return x;
  // הקלדה: "אחת עש" + "ר" נראה כמו "אחת עשר" (11), אבל השעה היא "אחת עשרה" והאות ה עוד בדרך. מחכים
  if(opts.typing&&atEnd&&lastW==='עשר'&&W.length>1&&FEM_UNIT.test(W[W.length-2]))return null;
  // הקלדה: "שש ועשר" + "ה" (ועשרה), "שבע עשרי" + "ם" (עשרים): הסיומת עוד בדרך. מחכים למילה הבאה
  if(opts.typing&&atEnd&&W.length>1&&(/^ו(?:עשר|עשרי|חמיש|חמישי)$/.test(lastW)||(/^(?:עשרי|שלושי|ארבעי|חמישי|שבעי|שמוני|תשעי)$/.test(lastW)&&numberish(W[W.length-2]))))return null;
  // הקלדה: שעה שלמה עד 10 אחרי "בשעה" בספרות (בשעה שלוש בצהריים ← בשעה 3 בצהריים), כשהמילה הבאה כבר ברורה שאינה המשך מספר
  if(opts.typing&&opts.times&&W.length>=3&&HOUR_WORD.test(W[W.length-3])&&true){
    const nx=lastW,hw=W[W.length-2],v=hourWord(hw);
    if(v!=null&&v<=10&&/^[א-ת]+$/.test(hw)&&nx.length>=2&&!/^ו/.test(nx)&&!numberish(nx)&&![...NUM_PREFIX_WORDS].some(w=>w.startsWith(nx))){
      return {start:tail[W.length-2].s,end:tail[W.length-2].e,text:String(v)};
    }
  }
  // אם המילה האחרונה היא חלק ממספר והרצף לא נגמר, מחכים
  let endI=W.length-1;
  if(numberish(lastW)){if(!atEnd)return null;}else endI=W.length-2;
  // הרצף: מילים מספריות רצופות עד endI
  let st=endI;while(st>=0&&numberish(W[st]))st--;
  st++;
  if(st>endI)return null;
  x=styleRules(c,st,endI);if(x!==undefined)return x;
  x=digitRule(c,endI);if(x!==undefined)return x;
  return runRules(c,st,endI);
}

/* המרה של טקסט שלם (הפלט של ה-AI): מספרים מ-11, אחוזים ותאריכים עם שם חודש.
   שעות ותאריכים עם סיומת לא נוגעים, כי בטקסט מוכן אין סיומות.
   עובר שורה אחרי שורה, כך שגם תמליל של כמה שעות עובר מהר */
const TOK=/[^\s\u00a0.,:;!?()"״]+/g, NEXT=/[\s\u00a0]+([^\s\u00a0.,:;!?()"״]+)/y;
export function convertLine(s,opts,ctx=''){
  if(!s||!/[א-ת]/.test(s))return s;
  const o={...opts,times:false};
  const off=ctx.length;s=ctx+s;
  TOK.lastIndex=off;let m;
  for(let guard=0;guard<4000&&(m=TOK.exec(s));guard++){
    const end=m.index+m[0].length;
    // הרצף נגמר אם המילה הבאה לא מספרית או שיש פיסוק
    NEXT.lastIndex=end;const nx=NEXT.exec(s);
    // אחרי היום בא "לחודש" (לשלישי, לפברואר): מחכים לסוף התאריך
    if(o.dates&&nx&&/^ל/.test(nx[1])&&(MONTHS.includes(nx[1].slice(1))||dayOrMonth(nx[1].slice(1))!=null))continue;
    if(nx&&numberish(nx[1]))continue;
    const w0=Math.max(0,end-160);
    o.next=nx?nx[1]:'';
    const r=convertBefore(s.slice(w0,end),true,o);
    if(!r||w0+r.start<off)continue;
    s=s.slice(0,w0+r.start)+r.text+s.slice(w0+r.end);
    TOK.lastIndex=w0+r.start+r.text.length;
  }
  // 20 אחוז ← 20%
  return s.slice(off).replace(/(\d)[\s\u00a0]+אחוז(ים)?(?![א-ת])/g,'$1%');
}
export function convertText(text,opts){
  if(!text)return text;
  return text.split('\n').map(l=>convertLine(l,opts)).join('\n');
}
