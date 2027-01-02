// למידת פיסוק: משווים את הנוסח שהמערכת הפיקה לנוסח הסופי שלך, ומתעדים איפה הוספת, הסרת או החלפת פסיק/נקודה/נקודתיים
// לפי המילים שסביבם. הסטטיסטיקה נשמרת ב-settings.punct.stats ומשמשת להצעות (ובהצלחה גבוהה מאוד, גם לתיקון אוטומטי).
// מפתח: 'b:מילה|הבאה' (המילה לפני המילה הבאה), 'l:הקודמת|מילה', 'u:מילה'. ערך: {'מ>ל':כמה פעמים}, '_' = בלי סימן
import {isOverlapNoteText} from './speakerV2/overlapFormat.js';
import {diffTokens} from './diffTokens.js';
import {stripAll} from './engine.js';
import {norm} from './learn.js';
import {textNodes} from './applyRules.js';
import {punctRuleTo,describeRule} from './textRules.js';

const TR=new Set(['','.',',',';',':','?']);
const code=t=>t===''?'_':t;
const unc=c=>c==='_'?'':c;
export const MAX_KEYS=4000;

function parseTok(text){
  const out=[];
  stripAll(String(text||'')).split(/\s+/).forEach(t=>{
    if(!t||/-[,.;:?]*$/.test(t)||/[⁦-⁩-]/.test(t))return;   // קטיעות ומילים מסומנות לא נספרות
    const tr=(t.match(/[,.;:!?…]+$/)||[''])[0];
    const core=norm(t);if(!core)return;
    out.push({core,trail:tr==='…'||tr==='!'?'.':tr});
  });
  return out;
}
const keysOf=(p,w,n,from,to)=>{
  const ks=[];
  if(n)ks.push('b:'+w+'|'+n);
  if(p)ks.push('l:'+p+'|'+w);
  // 'n:' = הסימן שאחרי כל מילה שבאה לפני המילה הבאה הזו ("..., נכון?", "..., כאילו"). נקודה לא נלמדת ממילה אחת
  if(n&&to!=='.')ks.push('n:'+n);
  if(from!=='.'&&to!=='.')ks.push('u:'+w);   // נקודה תלויה במשפט, לא במילה לבד
  return ks;
};
export function learnPunct(base,final,stats0){
  const S={};Object.entries(stats0||{}).forEach(([k,v])=>{S[k]={...v};});
  const B=parseTok(base),F=parseTok(final);
  if(!B.length||!F.length)return {stats:S,changed:0};
  const parts=diffTokens(B.map(t=>t.core),F.map(t=>t.core));
  const pairs=[];let i=0,j=0;
  parts.forEach(pt=>{
    if(!pt.added&&!pt.removed){for(let k=0;k<pt.count;k++)pairs.push([i+k,j+k]);i+=pt.count;j+=pt.count;}
    else if(pt.added)j+=pt.count;else i+=pt.count;
  });
  const evs=pairs.map(([a,b])=>({w:F[b].core,p:b>0?F[b-1].core:'',n:b+1<F.length?F[b+1].core:'',from:B[a].trail,to:F[b].trail}))
    .filter(e=>TR.has(e.from)&&TR.has(e.to));
  let changed=0;
  evs.filter(e=>e.from!==e.to).forEach(e=>{
    changed++;
    keysOf(e.p,e.w,e.n,e.from,e.to).forEach(k=>{const o=S[k]||(S[k]={});const c=code(e.from)+'>'+code(e.to);o[c]=(o[c]||0)+1;
      if(k[0]==='n')o['@'+e.w]=1;});   // אילו מילים קדמו: כלל לפי המילה הבאה דורש לפחות שתי מילים שונות
  });
  // מה שנשאר כמו שהיה: נספר רק במפתחות שכבר עוקבים אחריהם
  evs.filter(e=>e.from===e.to).forEach(e=>{
    keysOf(e.p,e.w,e.n,e.from,e.to).forEach(k=>{if(S[k]){const c=code(e.from)+'>'+code(e.from);S[k][c]=(S[k][c]||0)+1;}});
  });
  const tot=v=>Object.entries(v).reduce((a,[c,b])=>a+(c[0]==='@'?0:b),0);
  const keys=Object.keys(S);
  if(keys.length>MAX_KEYS)keys.sort((a,b)=>tot(S[a])-tot(S[b])).slice(0,keys.length-MAX_KEYS).forEach(k=>delete S[k]);
  return {stats:S,changed};
}

// הסימון שהמערכת צריכה להציע אחרי מילה: null אם אין ראיות מספיקות
// auto:2 = כמו המילים (תיקון אוטומטי אחרי שתי תיקונים עקביים). יחס גבוה מבטיח שהשארה ידנית באותו הקשר עוצרת את התיקון
export const TH={b:{min:2,ratio:.75,auto:2,autoRatio:.9},l:{min:2,ratio:.75,auto:2,autoRatio:.9},n:{min:2,ratio:.85,auto:2,autoRatio:.9},u:{min:2,ratio:.85,auto:2,autoRatio:.9}};
export function decide(S,p,w,n,cur){
  if(!S||!TR.has(cur))return null;
  const ks=[];if(n)ks.push('b:'+w+'|'+n);if(p)ks.push('l:'+p+'|'+w);if(n)ks.push('n:'+n);ks.push('u:'+w);
  for(const k of ks){
    const e=S[k];if(!e)continue;
    const kind=k[0],th=TH[kind];
    if(kind==='n'&&Object.keys(e).filter(c=>c[0]==='@').length<2)continue;   // מילה אחת בלבד = הקשר צר, לא כלל על המילה הבאה
    if(kind==='u'&&cur==='.')continue;
    const mine=Object.entries(e).filter(([c])=>c.startsWith(code(cur)+'>'));
    const total=mine.reduce((a,[,v])=>a+v,0);if(!total)continue;
    const [bc,bn]=mine.sort((a,b)=>b[1]-a[1])[0];const to=unc(bc.split('>')[1]);
    if(to===cur){if(bn>=th.min)return null;continue;}   // כאן השארת: לא מציעים
    if((kind==='u'||kind==='n')&&to==='.')continue;
    if(bn>=th.min&&bn/total>=th.ratio)return {to,kind,count:bn,total,key:k,auto:bn>=th.auto&&bn/total>=th.autoRatio};
  }
  return null;
}
const setTrail=(tok,to)=>tok.replace(/[,.;:!?…]+$/,'')+to;

// תיקון אוטומטי של מה שנלמד היטב (רק במילה שאינה אחרונה בשורה). text: שורה אחת מהמנוע
export function autoPunct(text,stats,rules){
  const hasRules=!!(rules&&rules.length);
  if((!stats&&!hasRules)||!text)return text;
  const parts=text.split(/(\s+)/);const W=[];for(let i=0;i<parts.length;i+=2)if(parts[i])W.push(i);
  const cores=hasRules?W.map(i=>norm(parts[i])):null;
  let ch=false;
  for(let a=0;a+1<W.length;a++){
    const t=parts[W[a]];if(/[⁦-⁩-]/.test(t)||/-[,.;:?]*$/.test(t))continue;
    const nt=parts[W[a+1]];if(/[⁦-⁩-]/.test(nt))continue;
    const core=norm(t),nc=norm(nt);if(!core||!nc)continue;
    const pc=a>0?norm(parts[W[a-1]]):'';
    const cur=(t.match(/[,.;:!?…]+$/)||[''])[0];
    const rt=hasRules?punctRuleTo(rules,cores,a,cur):null;   // כללים שכתבת במילים קודמים ללמידה
    if(rt){parts[W[a]]=setTrail(t,rt.to);ch=true;continue;}
    const d=stats?decide(stats,pc,core,nc,cur==='!'||cur==='…'?'.':cur):null;
    if(d&&d.auto){parts[W[a]]=setTrail(t,d.to);ch=true;}
  }
  return ch?parts.join(''):text;
}

// הצעות לתמליל הפתוח, במבנה של "החלת הכללים" (nodes+changes), כדי להציג ולהחיל באותו חלון
export function planPunct(root,stats,rules){
  const nodes=[],changes=[];let id=0;
  const hasRules=!!(rules&&rules.length);
  if(!stats&&!hasRules)return {nodes,changes};
  [...root.querySelectorAll('p')].forEach((p,pi)=>{
    if(/\b(h1|h2|h3|tagline)\b/.test(p.className)||(!p.querySelector?.('b.sp')&&isOverlapNoteText(p.textContent)))return;
    const next=p.nextElementSibling;
    const overlapFollows=next&&!next.querySelector?.('b.sp')&&isOverlapNoteText(next.textContent);
    const tns=textNodes(p);
    tns.forEach((node,ni)=>{
      const s=node.data;const re=/\S+/g;const toks=[];let m;
      while((m=re.exec(s)))toks.push({t:m[0],a:m.index,b:m.index+m[0].length});
      const firstOk=!node.previousSibling||(node.previousSibling.nodeType===1&&node.previousSibling.matches&&node.previousSibling.matches('b.sp'));
      const lastNode=ni===tns.length-1&&!node.nextSibling;
      const segs=[];let pos=0,any=false;
      const cores=hasRules?toks.map(k=>norm(k.t)):null;
      toks.forEach((k,x)=>{
        if(x===0&&!firstOk)return;
        const isLast=x===toks.length-1;
        if(isLast&&!lastNode)return;
        if(/-[,.;:?]*$/.test(k.t))return;
        const core=norm(k.t);if(!core)return;
        const nc=isLast?'':norm(toks[x+1].t);
        const pc=x>0?norm(toks[x-1].t):'';
        const cur0=(k.t.match(/[,.;:!?…]+$/)||[''])[0];const cur=cur0==='!'||cur0==='…'?'.':cur0;
        if(isLast&&overlapFollows&&cur0===',')return;
        const rt=hasRules?punctRuleTo(rules,cores,x,cur):null;
        if(rt&&isLast)return;   // לא מוסיפים פסיק בסוף פסקה
        const d=rt?{to:rt.to,rule:rt.rule}:(stats?decide(stats,pc,core,nc,cur):null);if(!d)return;
        // סוף פסקה: לא מציעים לשנות נקודה סופית
        if(isLast&&cur==='.')return;
        const after=setTrail(k.t,d.to);if(after===k.t)return;
        segs.push({lit:s.slice(pos,k.a)});
        const c={id:++id,kind:'pn',before:k.t,after,line:pi+1,left:s.slice(Math.max(0,k.a-30),k.a),right:s.slice(k.b,k.b+30),
          why:d.rule?`לפי הכלל שכתבת: ${describeRule(d.rule)}`:`נלמד ${d.count} מתוך ${d.total} פעמים`+(d.kind==='b'?` אחרי "${core}" לפני "${nc}"`:d.kind==='n'?` לפני "${nc}"`:d.kind==='l'?` אחרי "${pc} ${core}"`:` אחרי "${core}"`)};
        segs.push({id:c.id,kind:'pn',text:after,before:k.t});changes.push(c);pos=k.b;any=true;
      });
      if(any){segs.push({lit:s.slice(pos)});nodes.push({node,segs});}
    });
  });
  return {nodes,changes};
}

// לתצוגה בעמוד "הזיכרון": מה נלמד, ממוין לפי כמה פעמים
export function listPunct(stats,off=[],minCount=2){
  const LBL={b:'אחרי "{w}" ולפני "{n}"',n:'לפני "{n}"',l:'אחרי "{p} {w}"',u:'אחרי "{w}"'};
  const rows=[];
  Object.entries(stats||{}).forEach(([k,e])=>{
    const kind=k[0],body=k.slice(2);let w,p='',n='';
    if(kind==='b')[w,n]=body.split('|');else if(kind==='n')n=body;else if(kind==='l')[p,w]=body.split('|');else w=body;
    Object.entries(e).forEach(([c,v])=>{
      if(!c.includes('>'))return;const [f,t]=c.split('>');if(f===t||v<minCount)return;
      const total=Object.entries(e).filter(([cc])=>cc.startsWith(f+'>')).reduce((a,[,x])=>a+x,0);
      rows.push({key:k,c,kind,w,p,n,from:unc(f),to:unc(t),count:v,total,where:LBL[kind].replace('{w}',w).replace('{n}',n).replace('{p}',p),off:off.includes(k+'#'+c)});
    });
  });
  return rows.sort((a,b)=>b.count-a.count).slice(0,200);
}

// "מה נלמד": פריטי פיסוק בצורה של רשימת הלמידה (LearnedList), לפי הסטטיסטיקה לפני ואחרי העבודה
export function punctItems(before,after){
  const act=(S,k,c)=>{
    const e=S&&S[k];if(!e||!e[c])return 'off';
    const [f]=c.split('>');const kind=k[0],th=TH[kind];
    const tot=Object.entries(e).filter(([cc])=>cc.startsWith(f+'>')).reduce((a,[,x])=>a+x,0);
    const v=e[c];
    return v>=th.auto&&v/tot>=th.autoRatio?'auto':v>=th.min&&v/tot>=th.ratio?'flag':'off';
  };
  const rank={off:0,flag:1,auto:2};
  const items=[];
  listPunct(after,[],1).forEach(r=>{
    const bef=before&&before[r.key]&&before[r.key][r.c]||0;
    if(r.count===bef)return;   // לא השתנה בעבודה הזו
    const now=act(after,r.key,r.c),was=act(before,r.key,r.c);
    items.push({punct:true,wrong:'פיסוק '+r.where+': '+(SIGN_HE[r.from]||r.from),right:SIGN_HE[r.to]||r.to,rule:ruleText(r),now,was,isNew:!bef,became:rank[now]>rank[was],fixed:r.count,left:now==='auto'?0:Math.max(1,TH[r.key[0]].auto-r.count)});
  });
  return items;
}
// משפט קריא על כלל פיסוק שנלמד: מתי ומה
const DO_HE={',':'יבוא פסיק','.':'תבוא נקודה',';':'יבוא נקודה ופסיק',':':'יבואו נקודתיים','?':'יבוא סימן שאלה','':'לא יבוא סימן'};
function ruleText(r){
  const act=DO_HE[r.to]||'יבוא '+r.to;
  if(r.kind==='b')return `אחרי "${r.w}", כשהמילה הבאה היא "${r.n}": ${act}`;
  if(r.kind==='n')return `לפני המילה "${r.n}" (אחרי המילה שלפניה): ${act}`;
  if(r.kind==='l')return `אחרי "${r.p} ${r.w}": ${act}`;
  return `אחרי "${r.w}": ${act}`;
}
const SIGN_HE={'':'בלי סימן',',':'פסיק','.':'נקודה',';':'נקודה ופסיק',':':'נקודתיים','?':'סימן שאלה'};
