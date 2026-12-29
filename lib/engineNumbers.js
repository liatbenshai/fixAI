import {UNITS,TENW,TENS,AMBIG,BIG_RE,NUM_PREFIXES,MONTHS,nv,splitPrefix,parseNum,digitOf,ID_KEY_RE,DIGIT_W} from './hebWords.js';
import {MK_OPEN,MK_KW,MK_CLOSE,outsideMarks,pad2} from './engineUtil.js';
import {state,fmtDate} from './engineParams.js';
import {DIGIT_DATE_RE,digitDate} from './digitDate.js';
// המרת מספרים, שעות ותאריכים בטקסט של התמליל. הועבר מ-engine.js בלי שינוי התנהגות.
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
export const DIGIT_W_RE=Object.keys(DIGIT_W).join('|');
export const HPI_RE=/(?<![א-ת])ח\s?[."״]?\s?פ\s?[."״]\s?י\.?(?![א-ת])|(?<![א-ת])ח[."״]פי(?![א-ת])/g;
// מספר שמוקרא ספרה אחרי ספרה: אחרי ת"ז, ח.פ, טלפון וכו' מ-3 ספרות, ובכל מקום מ-5 ספרות ברצף
export function convertDigitRuns(s,st){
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
export function convertNumberWords(s,st){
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
        parts[W[a+1]]=MK_OPEN+(state.RP.timePad?pad2(hour):String(hour))+':'+pad2(min)+MK_CLOSE+trail;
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
    if(r.value<=state.RP.numMin && !FORCE_RE.test(after))continue;
    // "בשש ועשרה", "בשמונה עשרה ועשר" -> ב-06:10, ב-18:10
    if(/^(?:ו?[בממל]|עד|ועד)$/.test(pre.prefix) && r.value>=1 && r.value<=24 && !P[lastIdx].trail){
      const m=minutesAt(P,lastIdx+1,true);
      if(m && m.min>=10){
        const h=state.RP.timePad?pad2(r.value):String(r.value);
        parts[W[a]]=p.lead+MK_OPEN+pre.prefix+'-'+h+':'+pad2(m.min)+MK_CLOSE+P[m.last].trail;
        for(let k=a+1;k<=m.last;k++)kill(k);
        st.time++;a=m.last;continue;
      }
    }
    // 1900-2099 לפי הקשר: שנת אלפיים / אלפיים עשרים וחמש ← שנה, אלפיים שקל / אלפיים לבד ← 2,000 (כמות)
    let val=String(r.value);
    if(r.value>=1900&&r.value<=2099){
      const prev=(a>0&&P[a-1]&&!P[a-1].trail)?P[a-1].core:'';
      const yr=/^(?:[והבלמכש]{0,2}-?)?(?:שנת|שנה|שנים)$/.test(prev)||(r.used>1&&!UNIT_AFTER_RE.test(after));
      if(!yr)val=r.value.toLocaleString('en-US');
    }
    const txt=(pre.prefix?pre.prefix+'-':'')+val;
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
export function formatDigits(s,st){
  s=s.replace(/(?<![\d.,:\/])(?<!\d-)(\d{1,3}(?:,\d{3}){2,}|\d{7,})(?![\d]|[.,:\/]\d|-\d)/g,(m,d,off,str)=>{
    if(!d.includes(',')&&!amountAt(str,off,d.length))return m;
    const w=bigWord(+d.replace(/,/g,''));if(!w)return m;st.comma++;return w;
  });
  s=mixDotted(s); // אחרי המיליונים: תשע נקודה 6,000,000 ← 9.6 מיליון
  // 2 מיליון 254 / 2 מיליון 254 אלף / 2 מיליון 50 אלף ← 2.254 / 2.254 / 2.05 מיליון (מספר אחרי המיליון מצטרף אליו)
  s=s.replace(/(^|[\s(⁦])(\d{1,3})(⁩?)\s+(מיליון|מיליארד)(⁩?)\s+⁦?(\d{3}(?!⁩?\s+[⁦⁨]?1,?000)|\d{1,3}(?=⁩?\s+(?:אלף(?![א-ת])|[⁦⁨]?1,?000(?![\d,]))))(⁩?)(?:\s+(?:אלף(?![א-ת])|[⁦⁨]?1,?000⁩?(?![\d,])))?(?!\d|[.,:\/]\d|-\d)/g,(m,a,d,c,w,c2,t,c3)=>{
    const frac=t.padStart(3,'0').replace(/0+$/,'');
    return a+d+(frac?'.'+frac:'')+c+' '+w+(c3||c2);
  });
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
    if(!state.RP.thousands)return m;
    st.comma++;return n.toLocaleString('en-US');
  });
  // 36 וחצי ← 36.5, 36 ורבע ← 36.25 (לא בשעה: "בשעה 6 וחצי", "ב-18 וחצי")
  s=s.replace(/(^|[\s(⁦])((?:[והכלמש]-)?)(\d+)(⁩?)\s+ו(חצי|רבע)(?![א-ת])/g,(m,a,p,d,c,f,off,str)=>{
    if(/שעה\s*⁦?$/.test(str.slice(Math.max(0,off-8),off+a.length)))return m;
    return a+p+d+(f==='חצי'?'.5':'.25')+c;
  });
  // 2 מיליון ו-200,000 / 2 מיליון 200,000 / 2 מיליון ו-254,000 ← 2.2 / 2.2 / 2.254 מיליון
  s=s.replace(/(^|[\s(⁦])(\d{1,3})(⁩?)\s+מיליון(⁩?)\s+⁦?(?:ו-?)?(\d{1,3}),000⁩?(?![\d,]|[.:\/]\d|-\d)/g,(m,a,d,c,c2,t)=>{
    const frac=t.padStart(3,'0').replace(/0+$/,'');
    return a+d+(frac?'.'+frac:'')+c+' מיליון'+c2;
  });
  // מיליון ו-200,000 ← 1.2 מיליון
  s=s.replace(/(^|[\s⁦])מיליון ⁦?ו-(\d{3},000|\d{6})⁩?/g,(m,a,d)=>{const v=+d.replace(/,/g,'');return v%100000===0&&v<1e6?a+(1+v/1e6)+' מיליון':m;});
  s=s.replace(/(\d[\d,.]*)(⁩?)\s+(?:אחוז|אחוזים)(?![א-ת])/g,(m,a,b)=>{st.pct++;return a+b+'%';});
  return s;
}

// ספרות עד 10 שעומדות לבד ("5 ילדים") מסומנות לבדיקה ידנית
export function markSmallDigits(s,st){
  return outsideMarks(s,seg=>seg.replace(/(?<![\d.,:\/])(?<!\d-)(\d{1,2})(?![\d.,:\/%]|-\d)(?!\s*(?:מיליון|מיליונים|מיליארד|מיליארדים|אחוז|אחוזים)(?![א-ת]))/g,(m,d)=>{
    if(+d>state.RP.numMin)return m;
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
function defaultYear(){
  const v=(state.yearInput||'').replace(/\D/g,'');
  if(v.length===2)return 2000+(+v);
  if(v.length===4)return +v;
  return new Date().getFullYear();
}
export function convertDates(s,st){
  // תאריך בספרות: 15/9/2026, 15.9.26, 1-8-2026
  // אחרי מספר ("129 9.9.25") זה לא תאריך אלא המשך של המספר
  s=s.replace(/(?<![\d.\/])(?<!\d[⁩]?\s[⁦]?)(\d{1,2})([.\/-])(\d{1,2})\2(\d{4}|\d{2})(?![\d\/]|\.\d)/g,(m,d,sep,mo,y)=>{
    if(+d<1||+d>31||+mo<1||+mo>12)return m;
    const out=fmtDate(+d,+mo,+y);
    if(out===m)return m;
    st.date++;return MK_OPEN+out+MK_CLOSE;
  });
  // יום וחודש בספרות כמו שנאמר: "ב-19 ל-11" ← ב-19.11
  s=outsideMarks(s,seg=>seg.replace(DIGIT_DATE_RE,(m,pfx,d,mo,off,str)=>{
    const pv=(str.slice(0,off).match(/([^\s]+)\s*$/)||[])[1]||'';
    const nx=(str.slice(off+m.length).match(/^\s*([^\s]+)/)||[])[1]||'';
    const out=digitDate(pfx,d,mo,pv,nx);
    if(!out)return m;
    st.date++;return MK_OPEN+out+MK_CLOSE;
  }));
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
    const out=(pfx?pfx+(state.RP.datePrefixDash?'-':''):'')+pad2(day)+' '+p.core+(year!==null?' '+year:'');
    const lead=(P[start]&&P[start].lead)||'';
    parts[W[start]]=lead+MK_OPEN+out+MK_CLOSE+trail;
    for(let k=start+1;k<=end;k++)kill(k);
    st.date++;m=end;
  }
  return parts.join('');
}
