// שיוך דוברים לפי השמות שהלקוח מסר, וקודים להחלפת דובר במסך העבודה
import {analyzeSpeakers,parseLines} from './engine.js';
import {parseFull} from './names.js';
import {roleVotes,orderMap,ordWord,genderOfRole} from './speakerHints.js';

// אותם קודים כמו בתוכנה שאת עובדת איתה: ב לדובר הראשון, ג לשני וכן הלאה
export const CODES=['ב','ג','ד','ה','ו','ז','ח','ט','י','כ','ל','מ','נ','ס','ע','פ','צ','ק','ר','ש','ת'];
export const COLORS=['#2e9d4f','#2f6fd6','#d93a3a','#8a4fd1','#e07a1f','#1a9fb0','#d6337f','#b08a12','#3aa58c','#6b4ae0'];
export const colorOf=i=>COLORS[i%COLORS.length];

const TITLES=/^(?:עו"ד|עו״ד|עורך|עורכת|הדין|ד"ר|ד״ר|דוקטור|מר|גברת|גב'|כבוד|השופט|השופטת|פרופ'|פרופסור|רו"ח)$/;
const toks=s=>String(s||'').replace(/[-־]/g,' ').split(/\s+/).map(t=>t.replace(/^ו(?=[א-ת]{3})/,'')).filter(t=>t&&!TITLES.test(t))
  .map(t=>t.replace(/[ךםןףץ]/g,c=>({'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'})[c]));

// האם השם שנשמע בשיחה ("ירוני", "עו"ד בן-שי") מתאים לשם שהלקוח מסר ("ירון בן-שי")
export function nameMatch(heard,client){
  const a=toks(heard),b=toks(client);
  let best=0;
  a.forEach(x=>b.forEach(y=>{
    if(x===y)best=Math.max(best,1);
    else if(x.length>=3&&y.length>=3&&(x.startsWith(y)||y.startsWith(x))&&Math.abs(x.length-y.length)<=2)best=Math.max(best,0.7);
  }));
  return best;
}

/* מחזיר לכל דובר בפלט ("Speaker 1") את השם שלו מרשימת הלקוח, עם הסבר.
   client: [{name, gender:'m'|'f'|''}] */
export function assignKnown(raw,client){
  const lines=parseLines(raw);
  const {info,order}=analyzeSpeakers(lines);
  const names=(client||[]).filter(c=>c.name&&c.name.trim()).map(c=>c.gender||!c.role?c:{...c,gender:genderOfRole(c.role)});
  const rv=roleVotes(lines,names);   // פניות לבעלי תפקיד: "אדוני היו"ר", "כבוד השופט", "אבא"
  const om=orderMap(names);          // מי מדבר ראשון, שני...
  const pairs=[];
  order.forEach(sp=>{
    const t=info[sp];
    const g=t.f>t.m?'f':(t.m>t.f?'m':'');
    const gStrong=Math.abs(t.f-t.m)>=2;
    names.forEach((c,ci)=>{
      let score=0,why='';
      Object.entries(t.names||{}).forEach(([n,sc])=>{
        const m=nameMatch(n,c.name);
        if(m&&sc*m>score){score=sc*m;why=t.why[n]||('נשמע השם '+n);}
      });
      const r=rv[sp]&&rv[sp][ci];
      if(r){score+=r.score;if(r.score>0&&!why)why=r.why;}
      const k=order.indexOf(sp)+1;   // הסדר שבו הדובר הופיע לראשונה
      if(om[k]===ci){score+=0.8;if(!why)why='מדבר'+(c.gender==='f'?'ת ':' ')+ordWord(k,c.gender)+', כמו שסימנת';}
      if(c.gender&&g){
        if(c.gender===g){score+=gStrong?1.5:0.5;if(!why)why=g==='f'?'לפי לשון נקבה בדיבור':'לפי לשון זכר בדיבור';}
        else if(gStrong)score-=3;
      }
      pairs.push({sp,ci,score,why});
    });
  });
  pairs.sort((a,b)=>b.score-a.score);
  const bySp={},usedC=new Set();
  pairs.forEach(p=>{
    if(p.score<1||bySp[p.sp]||usedC.has(p.ci))return;
    bySp[p.sp]={ci:p.ci,why:p.why,sure:p.score>=2};usedC.add(p.ci);
  });
  // דובר אחד ושם אחד שנשארו: משייכים בדרך החיסול, אם המין לא סותר
  const leftSp=order.filter(sp=>!bySp[sp]);
  const leftC=names.map((c,i)=>i).filter(i=>!usedC.has(i));
  if(leftSp.length===1&&leftC.length===1){
    const t=info[leftSp[0]],c=names[leftC[0]];
    const g=t.f>t.m?'f':(t.m>t.f?'m':'');
    if(!(c.gender&&g&&c.gender!==g&&Math.abs(t.f-t.m)>=2))bySp[leftSp[0]]={ci:leftC[0],why:'השם היחיד שנשאר',sure:false};
  }
  return order.map(sp=>{
    const t=info[sp],a=bySp[sp];
    const g=t.f>t.m?'f':(t.m>t.f?'m':'');
    return {orig:sp,count:t.count,
      name:a?names[a.ci].name.trim():(names.length?'':(t.name||'')),
      gender:a?(names[a.ci].gender||g):g,
      why:a?a.why:(!names.length&&t.name?t.nameWhy||'':''),
      sure:a?a.sure:false};
  });
}

// שמות סופיים: דובר בלי שם מקבל "דובר 1" / "דוברת 1", מספור נפרד לכל מין
export function finalLabels(rows){
  let m=0,f=0;
  return rows.map(r=>({...r,label:(r.name||'').trim()||(r.gender==='f'?'דוברת '+(++f):'דובר '+(++m))}));
}

// רשימת הדוברים של עבודה, עם קוד וצבע לכל אחד
export function speakerList(labels){
  const seen=[];
  labels.forEach(l=>{if(!seen.some(s=>s.name===l.label))seen.push({name:l.label,gender:l.gender||''});});
  return assignCodes(seen).map((s,i)=>({...s,color:colorOf(i)}));
}

/* האות של דובר: האות הראשונה של השם הפרטי, ואם היא תפוסה, של שם המשפחה (בלי תארים כמו מר, גב', עו"ד).
   שם כללי ("דובר 1") או ששתי האותיות תפוסות: האות הפנויה הבאה ברשימה */
const FINAL_TO={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
const letterOf=w=>{const c=String(w||'').replace(/^[^א-תA-Za-z]+/,'')[0]||'';return FINAL_TO[c]||c;};
export function codeFor(sp,used){
  const taken=c=>!c||used.has(c);
  const name=String((sp&&(sp.full||sp.name))||'').trim();
  if(name&&!/^(?:דובר|דוברת|speaker)\s*\d*$/i.test(name.split(',')[0].trim())){
    const f=parseFull(name);
    for(const w of [f&&f.first,f&&f.last]){const c=letterOf(w);if(c&&/[א-ת]/.test(c)&&!taken(c))return c;}
  }
  return CODES.find(c=>!used.has(c))||'';
}
// קודים לרשימה שלמה: מי שכבר יש לו אות שומר אותה
export function assignCodes(list){
  const used=new Set(list.map(s=>s.code).filter(Boolean));
  return list.map(s=>{if(s.code)return s;const code=codeFor(s,used);used.add(code);return {...s,code};});
}
