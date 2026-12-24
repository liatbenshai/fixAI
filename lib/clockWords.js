import {parseNum,splitPrefix} from './hebWords.js';
import {MK_OPEN,MK_CLOSE,outsideMarks,pad2} from './engineUtil.js';
import {state} from './engineParams.js';
/* שעות במילים בלי "בשעה": שש וחצי ← 06:30, חמש ועשרים ← 05:20, רבע לשש ← 05:45.
   אין הכרעה בין בוקר לערב, לכן השעה נשארת כפי שנאמרה (בלי להוסיף 12).
   מתג: state.RP.clockWords (ברירת מחדל פעיל). משותף להקלדה ולמנוע ה-AI */

// שעה בלשון נקבה בלבד: "שלוש וחצי", לא "שלושה וחצי" (שלושה וחצי קילו)
const HOURS={'אחת':1,'שתיים':2,'שתים':2,'שלוש':3,'ארבע':4,'חמש':5,'שש':6,'שבע':7,'שמונה':8,'תשע':9,'עשר':10};
const HOUR2={'אחת עשרה':11,'שתים עשרה':12,'שתיים עשרה':12};
// שעות 13 עד 19 (שמונה עשרה): רק בצורת "לפני שעה", כדי לא לשנות את "חמש עשרה וחצי"
const HOUR3={'שלוש עשרה':13,'ארבע עשרה':14,'חמש עשרה':15,'שש עשרה':16,'שבע עשרה':17,'שמונה עשרה':18,'תשע עשרה':19};
const hour3=(w,n)=>HOUR3[w+' '+(n||'')]?[{h:HOUR3[w+' '+n],used:2,prefix:''}]:[];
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
  // רבע לשש, עשרים לשמונה, שלוש דקות לתשע, רבע לחצות: דקות לפני שעה
  const f=words[0].match(/^([בלמ]?-?)(רבע|עשרה|עשר|חמש|חמישה|עשרים)$/);
  let mv=null,used=0,pf='';
  if(f){
    pf=f[1].replace('-','');
    if(f[2]==='רבע'){mv=15;used=1;}
    else{
      let minWords=[f[2]];used=1;
      if(f[2]==='עשרים'&&words[1]==='וחמש'){minWords=['עשרים','וחמש'];used=2;}
      const mq=parseNum(minWords);
      if(mq&&mq.used===minWords.length&&BEFORE_OK.has(mq.value))mv=mq.value;
    }
  }
  if(/^(?:דקות|דקה)$/.test(words[used]||''))mv=null; // "עשר דקות לתשע": הכמות באה עם המילה דקות
  // "שלוש דקות לתשע", "עשר דקות לתשע": כמות דקות (1 עד 29) ואז המילה דקות
  if(mv==null&&words[0]==='דקה'&&words[1]&&words[1][0]==='ל'){mv=1;used=1;}
  if(mv==null){
    for(const n of [3,2,1]){
      const mw=words.slice(0,n);if(mw.length<n||!/^(?:דקות|דקה)$/.test(words[n]||''))continue;
      const first=mw[0].match(/^([בלמ]?-?)(.+)$/);
      for(const [p0,w0] of [['',mw[0]],...(first?[[first[1].replace('-',''),first[2]]]:[])]){
        const q=n===1&&w0==='שתי'?{used:1,value:2}:parseNum([w0,...mw.slice(1)]);
        if(q&&q.used===n&&q.value>=1&&q.value<30){mv=q.value;used=n+1;pf=p0;break;}
      }
      if(mv!=null)break;
    }
  }
  if(mv!=null){
    const hw=words[used];
    if(hw&&hw[0]==='ל'){
      const base=hw.slice(1);
      if(base==='חצות')return {prefix:pf,text:hhmm(23,60-mv),used:used+1,kind:'before'};
      if(/^ה?צהרי?יים$|^ה?צהרים$/.test(base))return {prefix:pf,text:hhmm(11,60-mv),used:used+1,kind:'before'};
      for(const h of [...hourOf([base,words[used+1]||''],0),...hour3(base,words[used+1])].sort((x,y)=>y.used-x.used)){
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

// כמות עם וחצי/ורבע: שלוש וחצי שעות ← 3.5 שעות, שעתיים וחצי ← 2.5 שעות, בן שלוש וחצי ← בן 3.5
const DUAL={'שעתיים':[2,'שעות'],'יומיים':[2,'ימים'],'שנתיים':[2,'שנים'],'חודשיים':[2,'חודשים'],'שבועיים':[2,'שבועות'],'דקותיים':[2,'דקות']};
export const DUAL_WORDS=Object.keys(DUAL);
const DEC_PREV=/^(?:בן|בת|גיל|בני|בנות|פי)$/;
const BIG_NEXT=/^(?:מיליון|מיליונים|מיליארד|מיליארדים)$/; // אלה מטופלים בכללים הקיימים
export function decimalFrom(words,prev,nextAt){
  const w0=words[0];
  const fr=x=>x==='וחצי'?'.5':x==='ורבע'?'.25':null;
  if(DUAL[w0]&&fr(words[1]))return {text:DUAL[w0][0]+fr(words[1])+' '+DUAL[w0][1],used:2,prefix:''};
  for(let i=1;i<=4&&i<words.length;i++){
    const f=fr(words[i]);if(!f)continue;
    const sp=splitPrefix(words[0]);
    const cores=[sp?sp.rest:words[0],...words.slice(1,i)];
    const q=parseNum(cores);
    if(!q||q.used!==i||q.value<1||q.value>999)return null;
    const next=nextAt(i+1);
    const unitNext=next&&UNIT_NEXT.test(next)&&!BIG_NEXT.test(next);
    if(!unitNext&&!(prev&&DEC_PREV.test(prev)))return null;
    return {text:q.value+f,used:i+1,prefix:sp?sp.prefix:''};
  }
  return null;
}
const MINW='(?:חצי|רבע|עשרה|עשר|חמישה|חמש|עשרים(?: וחמש)?|שלושים(?: וחמש)?|ארבעים(?: וחמש)?|חמישים(?: וחמש)?)';
const DIGIT_CLOCK_RE=new RegExp('(^|[\\s(])((?:[במל]-)?)(\\d{1,2})(:00)?(⁩?)\\s+(ו'+MINW+')(?:\\s+(?:דקות|דקה))?(?![א-ת])(\\s+[א-ת"]+)?','g');
const nextOf=x=>(x||'').trim();
// מנוע ה-AI: מעביר שעות במילים ובספרות לשעה עם דקות. st.time נספר
export function convertClockWords(s,st){
  if(state.RP.clockWords===false)return s;
  return outsideMarks(s,seg=>{
    // 18:00 וחצי ← 18:30, ב-6 וחצי ← ב-06:30 (בלי ":00" רק עם תחילית ב/ל/מ)
    seg=seg.replace(DIGIT_CLOCK_RE,(m,a,p,h,z,c,mn,nx,off,str)=>{
      const pw0=(str.slice(0,off+a.length).match(/([א-ת]+)\s*$/)||[])[1]||'';
      const hourCtx=z||p||/^(?:ב|ה|מ|ל|ו)?שעה$/.test(pw0);
      if(+h>(hourCtx?24:12)||+h<1&&!z)return m;
      const next=nextOf(nx).split(/\s+/)[0];
      // יחידה אחריו: זו כמות (3 וחצי שעות ← 3.5 שעות, כלל אחר), לא שעה
      if(!z&&next&&UNIT_NEXT.test(next))return m;
      if(!z&&!p){ // "6 וחצי" בלי תחילית: שעה רק אם לא בא אחרי בן/גיל/מילת כמות
        const pw=(str.slice(0,off+a.length).match(/([א-ת]+)\s*$/)||[])[1]||'';
        if(PREV_BLOCK.test(pw))return m;
      }
      const w=minutesAfter(mn.split(' '),0);
      if(!w)return m;
      st.time++;
      return a+MK_OPEN+p+h+':'+pad2(w.min)+MK_CLOSE+(nx||'');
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
      const c=clockFrom(words);
      const prev=a>0&&T[a-1]?T[a-1].core:'';
      const nextAt=n=>W[a+n]!==undefined&&!(T[a+n-1]&&T[a+n-1].trail)?parts[W[a+n]].replace(/^[^א-ת]+|[^א-ת"״]+$/g,''):'';
      if(c&&c.kind==='after'&&prev&&/^(?:ב|ה|מ|ל|ו)?שעה$/.test(prev))continue;
      if(c&&!clockBlocked(prev,nextAt(c.used))){
        const last=a+c.used-1;
        parts[W[a]]=t.lead+MK_OPEN+(c.prefix?c.prefix+'-':'')+c.text+MK_CLOSE+T[last].trail;
        for(let k=a+1;k<=last;k++){parts[W[k]]='';parts[W[k]-1]='';}
        st.time++;a=last;continue;
      }
      // כמות ולא שעה
      const d=decimalFrom(words,prev,nextAt);
      if(d){
        const last=a+d.used-1;
        parts[W[a]]=t.lead+MK_OPEN+(d.prefix?d.prefix+'-':'')+d.text+MK_CLOSE+T[last].trail;
        for(let k=a+1;k<=last;k++){parts[W[k]]='';parts[W[k]-1]='';}
        st.num++;a=last;
      }
    }
    return parts.join('');
  });
}
