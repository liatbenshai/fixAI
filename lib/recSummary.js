// סיכום ההקלטה לפני שמתחילים לעבוד: אורך, כמה דוברים זוהו, מי מהרשימה נשמע ומי חסר, ומה חשוד.
// כלל: שום שם לא מנחש. "נשמע" = יש לו דובר שזוהה בראיה מהטקסט; "נזכר" = השם מופיע בטקסט בלי שיוך לדובר.
import {parseLines,tsSeconds} from './engine.js';
import {fmtTime} from './doc.js';

const TS=/[\(\[]\s*(\d{1,2}(?::\d{1,2}){1,2})\s*[\)\]]/g;
export function lastTextTime(raw){
  let max=null,m;TS.lastIndex=0;
  while((m=TS.exec(String(raw||'')))){
    const p=m[1].split(':').map(Number);
    const s=p.length===3?p[0]*3600+p[1]*60+p[2]:p[0]*60+p[1];
    if(max==null||s>max)max=s;
  }
  return max;
}
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// השם הפרטי בטקסט, עם אות שימוש אפשרית לפניו (ל/ב/מ/ה/ו/ש/כ)
export function mentioned(raw,name){
  const first=String(name||'').trim().split(/\s+/)[0];
  if(!first||first.length<2)return false;
  return new RegExp('(^|[^א-ת])[ולבמהשכ]{0,2}'+esc(first)+'(?![א-ת])').test(raw);
}

// p: {raw, rows (שיוך הדוברים), names (רשימת הלקוח), prevNames (מהדיון הקודם בתיקייה), duration (שניות)}
export function recSummary({raw='',rows=[],names=[],prevNames=[],duration=null,folders=[],folderId='',absent=[]}){
  const lines=parseLines(raw);
  const textLen=lastTextTime(raw);
  const listed=names.map(c=>{
    const n=c.name.trim();
    const row=rows.find(r=>r.name&&r.name.trim()===n);
    return {name:n,full:(c.full||'').trim(),status:row?'heard':mentioned(raw,n)?'mentioned':'missing',why:row?row.why:'',sure:row?!!row.sure:false,count:row?row.count:0};
  });
  const out={duration,textLen,speakers:rows.length,paragraphs:lines.length,listed,
    heard:listed.filter(x=>x.status==='heard'),mentioned:listed.filter(x=>x.status==='mentioned'),
    missing:listed.filter(x=>x.status==='missing'&&!absent.includes(x.name)),absentMarked:listed.filter(x=>x.status==='missing'&&absent.includes(x.name)),unnamed:rows.filter(r=>!(r.name||'').trim()),flags:[]};
  const issues=[];
  const add=(kind,text,extra={})=>issues.push({id:kind+':'+(extra.orig||extra.name||extra.folder||''),kind,text,solvable:kind!=='decision',...extra});
  const samples=sampleWindows(raw,rows,duration);
  out.samples=samples;
  // בעיות שאפשר לפתור בלחיצה: לכל אחת action (מה לעשות) והאפשרויות שלה
  rows.filter(r=>!(r.name||'').trim()).forEach(r=>add('unnamed',`"${r.orig}" בלי שם: לא נמצאה ראיה בטקסט מי זה.`,{orig:r.orig,gender:r.gender||'',sample:samples[r.orig]||null}));
  rows.filter(r=>r.name&&!r.sure).forEach(r=>add('weak',`${r.name} שויך לפי ראיה חלשה (${r.why||'סדר הדיבור'}). כדאי לוודא.`,{orig:r.orig,name:r.name,sample:samples[r.orig]||null}));
  rows.filter(r=>r.count<=1&&rows.length>2).forEach(r=>add('oneLine',`"${r.orig}" דיבר שורה אחת בלבד. אולי זיהוי שגוי של דובר.`,{orig:r.orig,name:r.name||'',sample:samples[r.orig]||null}));
  out.missing.forEach(x=>add('absent',`${x.name} ברשימה ולא נשמע ולא נזכר.`,{name:x.name}));
  // הקובץ שייך אולי לתיקייה אחרת: בתיקייה הנוכחית אף אחד לא נשמע, ובתיקייה אחרת כמה מהאנשים כן
  const heardNames=rows.map(r=>(r.name||'').trim()).filter(Boolean);
  const hit=fo=>(fo.client||[]).filter(c=>c.name&&(heardNames.includes(c.name.trim())||mentioned(raw,c.name))).length;
  const here=folders.find(x=>x.id===folderId);
  if(raw.trim()&&(!here||hit(here)===0)){
    const best=folders.filter(x=>x.id!==folderId).map(x=>({x,n:hit(x)})).filter(o=>o.n>=2||(o.n===1&&(o.x.client||[]).length<=2)).sort((a,b)=>b.n-a.n);
    if(best.length&&(best.length===1||best[0].n>best[1].n))
      add('folder',`${best[0].x.client.filter(c=>c.name&&(heardNames.includes(c.name.trim())||mentioned(raw,c.name))).map(c=>c.name.trim()).join(', ')} מופיעים ברשימה של התיקייה "${best[0].x.name}"${here?`, ולא ברשימה של "${here.name}"`:''}.`,{folder:best[0].x.id,folderName:best[0].x.name});
  }
  // מה שאי אפשר לפתור בלחיצה: דורש החלטה
  const dec=t=>add('decision',t,{orig:'d'+issues.length});
  if(rows.length&&names.length&&rows.length>names.length)dec(`בפלט ${rows.length} דוברים וברשימה ${names.length}. ייתכן שחסר מישהו ברשימה, או שדובר אחד פוצל לשניים.`);
  if(rows.length&&names.length&&rows.length<names.length)dec(`בפלט ${rows.length} דוברים וברשימה ${names.length}. ייתכן ששני דוברים התאחדו, או שמישהו מהרשימה לא דיבר.`);
  if(duration&&textLen!=null){
    if(textLen>duration*1.05+10)dec(`התמלול מגיע עד ${fmtTime(textLen,true)} וההקלטה באורך ${fmtTime(duration,true)}. ייתכן שזה לא הקובץ הנכון.`);
    else if(textLen<duration*0.7)dec(`התמלול נגמר ב-${fmtTime(textLen,true)} וההקלטה באורך ${fmtTime(duration,true)}. ייתכן שחלק מההקלטה לא תומלל.`);
  }
  if(prevNames.length&&rows.length&&!listed.some(x=>x.status!=='missing')&&!prevNames.some(n=>mentioned(raw,n)))
    dec('אף אחד מהדוברים הקודמים של הלקוח לא נשמע או נזכר בטקסט. כדאי לוודא שהקובץ שייך ללקוח הזה.');
  // כל בעיה שקשורה לדובר מקבלת יעדי שמיעה: מי שלא ידוע מי הוא (או שחסר מישהו ברשימה) תמיד יכול להישמע.
  // הממשק מציג יעדים אלה לכל שורה בלי תלות בסוג הבעיה, כך ששורה לא יכולה להישאר בלי שמיעה.
  const tgt=r=>({id:'l:'+r.orig,label:r.orig,win:samples[r.orig]||null,text:(samples[r.orig]&&samples[r.orig].text)||''});
  issues.forEach(i=>{
    if(i.kind==='unnamed'||i.kind==='weak'||i.kind==='oneLine'){const r=rows.find(x=>x.orig===i.orig);if(r)i.listen=[tgt(r)];}
    else if(i.kind==='absent'){const un=rows.filter(r=>!(r.name||'').trim()||!r.sure);i.listen=(un.length?un:rows).map(tgt);}
  });
  out.issues=issues;
  out.fixable=issues.filter(i=>i.solvable);
  out.decisions=issues.filter(i=>!i.solvable);
  // תאימות לאחור: טקסטי החשדות (בלי "חסר ברשימה", שהוא תוצאה של השוואה ולא חשד)
  out.flags=issues.filter(i=>i.kind!=='absent'&&i.kind!=='unnamed').map(i=>i.text);
  return out;
}

// קטע של עד 10 שניות לכל דובר שבפלט, להשמעה בלחיצה: מהשורה הארוכה ביותר מבין הראשונות שלו (הכי הרבה דיבור רצוף).
// {orig: {t,e,text}}. בלי זמנים בפלט אין קטע.
export function sampleWindows(raw,rows,duration=null,len=10){
  const src=String(raw||'').split('\n');
  const lines=[];
  src.forEach(l=>{const p=parseLines(l)[0];if(p&&p.speaker)lines.push({speaker:p.speaker,text:p.content,t:tsSeconds(l)});});
  const out={};
  rows.forEach(r=>{
    let best=null;
    lines.forEach((l,i)=>{
      if(l.speaker!==r.orig||l.t==null)return;
      const nx=lines.slice(i+1).find(x=>x.t!=null&&x.t>l.t);
      const room=nx?nx.t-l.t:(duration!=null?duration-l.t:len);
      const words=l.text.split(/\s+/).filter(Boolean).length;
      const sc=Math.min(words,25)+Math.min(room,len)*2;
      if(!best||sc>best.sc)best={sc,t:l.t,e:Math.min(l.t+len,l.t+Math.max(room,3),duration!=null?duration:Infinity),text:l.text.slice(0,70)};
    });
    if(best&&best.e-best.t>=1)out[r.orig]={t:best.t,e:best.e,text:best.text};
  });
  return out;
}
