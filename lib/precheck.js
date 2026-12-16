/* בדיקה לפני ייצוא: מקומות שכדאי להעיף עליהם מבט. פונקציה טהורה, בלי DOM, כדי שאפשר לבדוק אותה.
   paras: [{body, spName, cls}] — body הוא הטקסט בלי שם הדובר, cls המחלקה של הפסקה (h1, h2, tagline).
   מחזירה [{i, at, len, kind, snip}]: i מספר הפסקה, at המקום בתוך body */
import {endsWithMark} from './typing.js';
import {KEEP_REPEAT} from './engine.js';
import {SUGGESTIONS} from './academy/index.js';

export const KINDS=[
  ['num','מספר שכדאי לבדוק','חצי במילים וחצי בספרות, או מספר מ-11 שנשאר במילים'],
  ['date','תאריך חשוד','תאריך מיד אחרי מספר, או יום/חודש שלא קיימים'],
  ['speaker','דובר','פסקה בלי דובר, או דובר בלי שם אמיתי'],
  ['repeat','מילה כפולה בלי פסיק','כן כן ← כן, כן'],
  ['punct','פסקה בלי סימן פיסוק בסוף',''],
  ['unclear','[לא ברור]','אולי כדאי לשמוע שוב'],
  ['excl','סימן קריאה',''],
  ['academy','הצעות לפי כללי האקדמיה','פסיק לפני ו\' החיבור (רק ברשימת מילים בודדות), נקודתיים לפני ציטוט, סימן כפול. רק הצעות: כבויות בהגדרות'],
];

const NUMW='(?:עשרים|שלושים|ארבעים|חמישים|שישים|שבעים|שמונים|תשעים|מאה|מאתיים|אלפיים|(?:אחת|שתים|שתיים|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע) עשרה|(?:אחד|שנים|שניים|שלושה|ארבעה|חמישה|שישה|שבעה|תשעה) עשר)';
const RULES=[
  ['num',/(?<![א-ת\d])(?:[א-ת]+ נקודה \d|\d+ נקודה [א-ת]+)/g],
  ['num',new RegExp('(?<![א-ת])[והבכלמש]{0,3}'+NUMW+'(?![א-ת])','g')],
  ['num',/(?<![\d:.])\d+ ו(?:חצי|רבע)(?![א-ת])/g],
  ['date',/\d[\d,.]* \d{1,2}\.\d{1,2}\.\d{2,4}(?!\d)/g],
  ['date',/(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})(?![\d.])/g,m=>+m[1]>31||+m[2]>12||+m[1]<1||+m[2]<1],
  ['unclear',/\[לא ברור\]/g],
  ['excl',/!/g],
];
const GENERIC_SP=/^(?:דובר|דוברת|speaker)\s*\d*$/i;

export function findIssues(paras,opts={}){
  const out=[];
  const snip=(t,at,len)=>{const a=Math.max(0,at-25),b=Math.min(t.length,at+len+25);return (a>0?'…':'')+t.slice(a,b)+(b<t.length?'…':'');};
  let seenSp=false;   // כבר היה דובר מעליו: פסקה בלי שם אחריו היא המשך של אותו דובר (Enter/Shift+Enter), לא חסרה
  paras.forEach((p,i)=>{
    const t=p.body||'';const cls=p.cls||'';
    const head=/\b(h1|h2|h3|tagline)\b/.test(cls);
    if(!head&&t.trim()){
      if(!p.spName&&!seenSp)out.push({i,at:0,len:0,kind:'speaker',snip:snip(t,0,0),why:'פסקה בלי דובר'});
      else if(GENERIC_SP.test(p.spName.trim()))out.push({i,at:0,len:0,kind:'speaker',snip:snip(t,0,0),why:`"${p.spName}" בלי שם`});
      if(p.spName)seenSp=true;
      if(!endsWithMark(t))out.push({i,at:t.length,len:0,kind:'punct',snip:snip(t,t.length,0)});
    }
    for(const [kind,re,test] of RULES){
      re.lastIndex=0;let m;
      while((m=re.exec(t))){
        if(m[0]==='')break;
        if(test&&!test(m))continue;
        out.push({i,at:m.index,len:m[0].length,kind,snip:snip(t,m.index,m[0].length),word:m[0]});
      }
    }
    if(!head)SUGGESTIONS.filter(r=>(opts||{})[r.id]!==false).forEach(r=>r.find(t).forEach(x=>out.push({i,at:x.at,len:x.len,kind:'academy',snip:snip(t,x.at,x.len),word:x.word,why:x.why})));
    const rr=/(?<![א-תA-Za-z])([א-תA-Za-z]+) \1(?![א-תA-Za-z])/g;let m;
    while((m=rr.exec(t)))if(!KEEP_REPEAT.has(m[1]))out.push({i,at:m.index,len:m[0].length,kind:'repeat',snip:snip(t,m.index,m[0].length),word:m[0]});
  });
  const order=Object.fromEntries(KINDS.map(([k],n)=>[k,n]));
  return out.sort((a,b)=>(a.i-b.i)||(a.at-b.at)||(order[a.kind]-order[b.kind]));
}
