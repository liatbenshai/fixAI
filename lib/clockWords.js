import {parseNum} from './hebWords.js';
import {MK_OPEN,MK_CLOSE,outsideMarks,pad2} from './engineUtil.js';
import {state} from './engineParams.js';
/* שעות במילים בלי "בשעה": שש וחצי ← 06:30, חמש ועשרים ← 05:20, רבע לשש ← 05:45.
   אין הכרעה בין בוקר לערב, לכן השעה נשארת כפי שנאמרה (בלי להוסיף 12).
   מתג: state.RP.clockWords (ברירת מחדל פעיל). משותף להקלדה ולמנוע ה-AI */

// שעה בלשון נקבה בלבד: "שלוש וחצי", לא "שלושה וחצי" (שלושה וחצי קילו)
const HOURS={'אחת':1,'שתיים':2,'שתים':2,'שלוש':3,'ארבע':4,'חמש':5,'שש':6,'שבע':7,'שמונה':8,'תשע':9,'עשר':10};
const HOUR2={'אחת עשרה':11,'שתים עשרה':12,'שתיים עשרה':12};
const MIN_OK=new Set([5,10,20,25,30,35,40,45,50,55]);
const BEFORE_OK=new Set([5,10,15,20,25]);
// אחרי הזמן באה יחידה או כמות: זו כמות ולא שעה
export const UNIT_NEXT=/^(?:שעות|שעה|דקות|דקה|ימים|יום|שנים|שנה|חודשים|חודש|שבועות|שבוע|אחוז|אחוזים|מיליון|מיליונים|מיליארד|מיליארדים|אלף|אלפים|מאות|מאה|שקל|שקלים|דולר|דולרים|אירו|יורו|ק"ג|קילו|קילוגרם|גרם|ליטר|מטר|מטרים|ק"מ|קילומטר|דונם|פעם|פעמים|אנשים|איש|ילדים|ילד|חברים|תלמידים|עובדים|משתתפים|דירות|משפחות|תושבים|בתים|מקרים|לקוחות|כוסות|כוס|יחידות|מ"ר|ש"ח|₪)$/;
// לפני הזמן: גיל וכמויות
const PREV_BLOCK=/^(?:בן|בת|גיל|בני|בנות|כמעט|מעל|מתחת|פי|ועוד|עוד)$/;

const pref=w=>{ // תחילית ב/ל/מ בלבד
  const m=w.match(/^([בלמ])-?(.+)$/);return m?m:null;
};
function hourOf(words,i){ // [{h,used,prefix}] מהמילה i, עד שתי מילים
  const out=[];
  const w=words[i];if(!w)return out;
  for(const [pf,rest] of [['',w],...(pref(w)?[[pref(w)[1],pref(w)[2]]]:[])]){
    if(HOURS[rest])out.push({h:HOURS[rest],used:1,prefix:pf});
    const two=words[i+1]?rest+' '+words[i+1]:'';
    if(HOUR2[two])out.push({h:HOUR2[two],used:2,prefix:pf});
  }
  // שתים עשרה: "שתים" + "עשרה"
  return out.sort((a,b)=>b.used-a.used);
}
// דקות אחרי השעה: ו+חצי / ורבע / ועשר / ועשרים וחמש ...  מחזיר {min,used} או null
export function minutesAfter(words,i){
  const w=words[i];if(!w||w[0]!=='ו')return null;
  const r=w.slice(1);let min=null,used=1;
  if(r==='חצי')min=30;
  else if(r==='רבע')min=15;
  else{
    for(const k of [2,1]){
      const parts=[r,...words.slice(i+1,i+k)];
      if(parts.length<k||!parts.every(x=>x))continue;
      const q=parseNum(parts);
      if(q&&q.used===k&&MIN_OK.has(q.value)){min=q.value;used=k;break;}
    }
  }
  if(min==null)return null;
  if(/^(?:דקות|דקה)$/.test(words[i+used]||''))used++;
  return {min,used};
}
const hhmm=(h,m)=>(state.RP.timePad===false?String(h):pad2(h))+':'+pad2(m);
// שעה שלמה בתחילת words: מחזיר {prefix,text,used} או null. אין בדיקת מילה אחרי/לפני
export function clockFrom(words){
  if(!words.length)return null;
  // שש וחצי, חמש ועשרים, שבע וחמישה
  for(const h of hourOf(words,0)){
    const m=minutesAfter(words,h.used);
    if(m)return {prefix:h.prefix,text:hhmm(h.h,m.min),used:h.used+m.used,kind:'after'};
  }
  // רבע לשש, עשרים לשמונה: דקות לפני שעה
  const f=words[0].match(/^([בלמ]?-?)(רבע|עשרה|עשר|חמש|חמישה|עשרים)$/);
  let minWords=null,pf='',used=0;
  if(f){pf=f[1].replace('-','');minWords=[f[2]];used=1;
    if(f[2]==='עשרים'&&words[1]==='וחמש'){minWords=['עשרים','וחמש'];used=2;}}
  if(minWords){
    const mq=minWords[0]==='רבע'?null:parseNum(minWords);
    const mv=minWords[0]==='רבע'?15:(mq&&mq.used===minWords.length?mq.value:null);
    const hw=words[used];
    if(mv!=null&&BEFORE_OK.has(mv)&&hw&&hw[0]==='ל'){
      for(const h of hourOf([hw.slice(1),words[used+1]||''],0)){
        if(h.prefix)continue;
        return {prefix:pf,text:hhmm(h.h===1?12:h.h-1,60-mv),used:used+h.used,kind:'before'};
      }
    }
  }
  return null;
}
// האם ההקשר מראה שזו כמות ולא שעה
export function clockBlocked(prev,next){
  return (prev&&PREV_BLOCK.test(prev))||(next&&UNIT_NEXT.test(next));
}

const MINW='(?:חצי|רבע|עשרה|עשר|חמישה|חמש|עשרים(?: וחמש)?|שלושים(?: וחמש)?|ארבעים(?: וחמש)?|חמישים(?: וחמש)?)';
const DIGIT_CLOCK_RE=new RegExp('(^|[\\s(])((?:[במל]-)?)(\\d{1,2})(:00)?(⁩?)\\s+(ו'+MINW+')(?:\\s+(?:דקות|דקה))?(?![א-ת])(\\s+[א-ת"]+)?','g');
const nextOf=x=>(x||'').trim();
// מנוע ה-AI: מעביר שעות במילים ובספרות לשעה עם דקות. st.time נספר
export function convertClockWords(s,st){
  if(state.RP.clockWords===false)return s;
  return outsideMarks(s,seg=>{
    // 18:00 וחצי ← 18:30, ב-6 וחצי ← ב-06:30 (בלי ":00" רק עם תחילית ב/ל/מ)
    seg=seg.replace(DIGIT_CLOCK_RE,(m,a,p,h,z,c,mn,nx)=>{
      if(!z&&!p)return m;
      if(+h>24)return m;
      const next=nextOf(nx);
      // אחרי "וחצי" המשך כמו "עשרה אנשים" הוא כמות נפרדת, לא נוגעים בה. אחרי דקות אחרות יחידה = כמות
      const mw=mn.slice(1);
      if(mw!=='חצי'&&next&&UNIT_NEXT.test(next.split(/\s+/)[0]))return m;
      const w=minutesAfter(mn.split(' '),0);
      if(!w)return m;
      st.time++;
      return a+MK_OPEN+p+hhmm(+h,w.min)+MK_CLOSE+(nx||'');
    });
    // שש וחצי, רבע לשש במילים
    const parts=seg.split(/(\s+)/);
    const W=[];for(let i=0;i<parts.length;i+=2)W.push(i);
    const T=W.map(i=>{const m=parts[i].match(/^([⁦⁨⁩"'(]*)([א-ת-]+)([^א-ת]*)$/);return m?{lead:m[1],core:m[2],trail:m[3]}:null;});
    for(let a=0;a<W.length;a++){
      const t=T[a];if(!t||t.lead.includes('"'))continue;
      const words=[];
      for(let b=a;b<W.length&&b<a+5;b++){
        if(!T[b]||(b>a&&T[b].lead)||(b>a&&T[b-1].trail))break;
        words.push(T[b].core);
      }
      const c=clockFrom(words);if(!c)continue;
      const last=a+c.used-1;
      const prev=a>0&&T[a-1]?T[a-1].core:'';
      const next=T[last+1]&&!T[last].trail?T[last+1].core:'';
      if(c.kind==='after'&&prev&&/^(?:ב|ה|מ|ל|ו)?שעה$/.test(prev))continue;
      if(clockBlocked(prev,next))continue;
      parts[W[a]]=t.lead+MK_OPEN+(c.prefix?c.prefix+'-':'')+c.text+MK_CLOSE+T[last].trail;
      for(let k=a+1;k<=last;k++){parts[W[k]]='';parts[W[k]-1]='';}
      st.time++;a=last;
    }
    return parts.join('');
  });
}
