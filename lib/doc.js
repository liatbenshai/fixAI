'use client';
// הנוסח של עבודה: הפקה מהפלט הגולמי, קריאה מהמסך, ולמידה ממנו.
// מסך העבודה ומסך הסקירה משתמשים באותו מבנה: פסקה עם data-t (שניות), שם דובר מודגש, ואז הטקסט
import {withKnown} from './knownFixes.js';
import {runPipeline,escHtml,DEFAULT_PARAMS,setRepeatKeep} from './engine.js';
import {convertText,numStylesOf,mergeNumStyles} from './numbers.js';
import {prePassOf} from './typing.js';
import {makeLearnFn,learnFromPair,contentOfLines,ruleAction,DEFAULT_LEARN,ruleKey,withJobs,bumpJobs} from './learn.js';
import {isWord,isOk,addOkWords,loadDict} from './hebDict.js';
import {learnPunct,autoPunct,punctItems} from './punct.js';
import {punctRulesOf,spellAsRules} from './textRules.js';
import {saveLearning,saveJob} from './db.js';
import {buildProposal,applyApproval,mergeRejected} from './learnReview.js';
import {inheritSpeakers} from './inheritSpeakers.js';
import {askLearn} from './askLearn.js';
import {snapCorrections,speakerCorrections,fixKey,confusions,mergeSpFixes} from './speakerFixes.js';
import {speakerLines} from './smartSpeakers.js';
import {finalLabels,CODES,colorOf,assignCodes} from './speakers.js';

// הערה בשורה נפרדת: פסקה שכולה בסוגריים אחד, למשל "(מדברים יחד)". סוגריים בתוך משפט של דובר לא נכללים
export function isNoteText(t){
  t=String(t||'').replace(/[\s\u00a0\u200e\u200f]+/g,' ').trim();
  if(t.length<3||t[0]!=='('||t[t.length-1]!==')')return false;
  let d=0;
  for(let i=0;i<t.length;i++){
    if(t[i]==='(')d++;else if(t[i]===')'){d--;if(d===0&&i<t.length-1)return false;}
  }
  return d===0;
}
export function linesToHtml(lines,speakers=[]){
  const color=n=>{const s=speakers.find(x=>x.name===n);return s?s.color:'';};
  return lines.map(l=>{
    const c=escHtml(l.content)
      .replace(/([af])([^~]*)(?:~([^]*))?/g,(m,k,id,c)=>`<mark class="lrn-${k}" data-id="${id}" data-ctx="${c||''}">`).replace(//g,'</mark>')
      .replace(/⁦/g,'<mark>').replace(/⁨/g,'<mark class="kw">').replace(/⁩/g,'</mark>');
    const t=l.t!=null?` data-t="${l.t}"`:'';
    if(!l.speaker)return `<p${t}${isNoteText(l.content)?' class="note"':''}>${c}</p>`;
    const col=color(l.speaker);
    return `<p${t}><b class="sp" contenteditable="false"${col?` style="color:${col}"`:''}>${escHtml(l.speaker)}:</b> ${c}</p>`;
  }).join('');
}

// משלים קוד וצבע לכל דובר, לפי הסדר
export const withCodes=sp=>assignCodes(sp).map((s,i)=>({...s,color:s.color||colorOf(i)}));

// פיסוק אוטומטי: כללים שנכתבו במילים (תמיד), ומה שנלמד מהתיקונים (אם לא כובה)
function punctFnOf(settings,opts){
  const rules=opts.optPunct!==false?punctRulesOf(settings):[];
  const stats=opts.optPunct!==false&&settings.punct&&settings.punct.stats&&!settings.punct.autoOff?settings.punct.stats:null;
  return stats||rules.length?t=>autoPunct(t,stats,rules):null;
}
// הרצת כל הכללים ומה שנלמד על פלט גולמי. rows: מיפוי הדוברים [{orig,name,gender}]
export function processRaw({raw,rows,settings,rules,year,speakers,meeting}){
  const lab=finalLabels(rows||[]);
  const speakerMap={},genderMap={};
  lab.forEach(r=>{speakerMap[r.orig]=r.label;genderMap[r.label]=r.gender;});
  const opts=settings.opts||{};
  const learned=rules.filter(r=>r.source!=='manual');
  const th=withJobs({autoConf:settings.autoConf,autoMin:settings.autoMin,flagConf:settings.flagConf},settings);
  // מספרים במילים בטקסט של ה-AI: לפי כללי ההקלדה (מ-11 לספרות, אחוזים, תאריכים עם שם חודש או עם שנה)
  // מספרים, אחוזים ותאריכים עם שם חודש מטופלים במנוע (optNum, optDate). כאן רק יום, חודש במספר ושנה (ב-01.02.26)
  // וצורות המספרים שנלמדו מהתיקונים שלך (סעיף 3.3)
  addOkWords(settings.okWords);setRepeatKeep(settings);
  const pre=prePassOf(settings);if(pre)raw=convertText(raw,pre);
  const res=runPipeline(raw,{
    opts,params:settings.params,year,kwText:settings.kw,speakerMap,genderMap,
    dropAh:!!meeting&&opts.optDropAh!==false,   // בישיבות מוחקים "אה" (אפשר לכבות בהגדרות)
    alwaysRules:withKnown([...rules,...spellAsRules(settings)]).filter(r=>r.source==='manual'&&r.mode!=='off').map(r=>({find:r.wrong,replace:r.right,word:r.word})),
    learnFn:opts.optLearn!==false?makeLearnFn(learned,th,{isWord,isOk,okCtx:settings.okCtx}):null,
    punctFn:punctFnOf(settings,opts)
  });
  // שומרים על הקודים והצבעים של דוברים קיימים, ומוסיפים חדשים בסוף
  const sp=(speakers||[]).map(s=>({...s}));
  lab.forEach(l=>{if(!sp.some(x=>x.name===l.label))sp.push({name:l.label,gender:l.gender||''});});
  const full=withCodes(sp);
  return {html:linesToHtml(res.lines,full),baseline:contentOfLines(res.baseline),report:res.report,foreign:res.foreign,speakers:full,labels:lab};
}

// קריאת הפסקאות מתוך המסך
/* סעיפים והחלטות בפרוטוקול:
   "סעיף 1: קריטריונים לבחירה" -> כותרת 1, "1. קריטריונים לבחירה"
   "החלטה סעיף מס' 1: אושר פה אחד" -> כותרת 2, כמו שנכתב */
const NUM_WORD=`(?:מס(?:פר|['׳"]|\\.)?\\s*)?`;
const H1_RE=new RegExp(`^\\s*סעיף\\s*${NUM_WORD}(\\d+)?\\s*:\\s*(\\S.*)$`);
// החלטה בכל הצורות: "החלטה:", "החלטה 5:", "החלטה מספר 5:", "החלטה סעיף מספר 1:", "החלטה לסעיף 3.1:", "החלטות:", "החלטה מס' חמש:"
const NUM_HEB='(?:אחת|אחד|שתיים|שניים|שתים|שלוש|שלושה|ארבע|ארבעה|חמש|חמישה|שש|שישה|שבע|שבעה|שמונה|תשע|תשעה|עשר|עשרה)';
const DEC_NUM=`(?:(?:ו?(?:ל|ב)?סעיף|בנושא)\\s*)?${NUM_WORD}(?:\\d+(?:\\.\\d+)*|${NUM_HEB}(?:\\s+עשרה?)?)?`;
const DEC_HEAD=`^\\s*(?:ה)?החלט(?:ה|ות)(?:\\s+${DEC_NUM})?(?:\\s+(?:ו?(?:ל|ב)?סעיף|בנושא)\\s*${NUM_WORD}(?:\\d+(?:\\.\\d+)*|${NUM_HEB}))?\\s*`;
const H2_RE=new RegExp(DEC_HEAD+`[:.-]\\s*\\S`);
// תת סעיף: "סעיף 3.1: ..." או "תת סעיף: ..." (גם "תת סעיף 3.1:", "סעיף משנה:") -> כותרת 2 בדף, "3.1 ..."
const SUB_PFX=`(?:תת[\\s-]*סעיף|סעיף\\s*(?:משנה|קטן))`;
const H3_RE=new RegExp(`^\\s*(?:${SUB_PFX}\\s*${NUM_WORD}(\\d+(?:\\.\\d+)*)?|סעיף\\s*${NUM_WORD}(\\d+(?:\\.\\d+)+))\\s*:\\s*(\\S.*)$`);
const H3_ALONE=new RegExp(`^\\s*(?:${SUB_PFX}\\s*${NUM_WORD}(\\d+(?:\\.\\d+)*)?|סעיף\\s*${NUM_WORD}(\\d+(?:\\.\\d+)+))\\s*:?\\s*$`);
// "סעיף 1:" או "החלטה:" לבד בשורה, והכותרת בשורה שאחריה
const H1_ALONE=new RegExp(`^\\s*סעיף\\s*${NUM_WORD}(\\d+)?\\s*:?\\s*$`);
const H2_ALONE=new RegExp(DEC_HEAD+`:\\s*$`);
// מספר אוטומטי לתת סעיף: מספר הסעיף האחרון ועוד מספר רץ ("3.1", "3.2")
// prev: רשימת הכותרות שלפני, [{h, text}]
export function subNumber(prev){
  let k=prev.length-1,c=1;
  for(;k>=0;k--){if(prev[k].h===1)break;if(prev[k].h===3)c++;}
  const pn=k>=0?(String(prev[k].text).match(/^\s*(\d+)/)||[])[1]:null;
  return pn?pn+'.'+c:String(c);
}
export function headingAlone(text){
  const t=String(text||'').replace(/\u00a0/g,' ');
  let m=t.match(H3_ALONE);if(m&&(m[1]||m[2]||/:/.test(t)))return {lvl:3,n:m[1]||m[2]||null};
  m=t.match(H1_ALONE);if(m&&(m[1]||/:/.test(t)))return {lvl:1,n:m[1]?+m[1]:null};
  if(H2_ALONE.test(t))return {lvl:2};
  return null;
}
export function headingOf(text){
  const t=String(text||'').replace(/ /g,' ');
  let m=t.match(H3_RE);if(m)return {lvl:3,n:m[1]||m[2]||null,title:m[3].trim()};
  m=t.match(H1_RE);if(m)return {lvl:1,n:m[1]?+m[1]:null,title:m[2].trim()};
  if(H2_RE.test(t))return {lvl:2,title:t.trim()};
  return null;
}
export function readParas(root){
  const out=[];
  if(!root)return out;
  // נקודות זמן ([[) לא נכנסות לטקסט. הרווחים שהיו סביבן מתכווצים לרווח אחד
  const tmFix=(p,t)=>p.querySelector('span.tm')?t.replace(/[ \u00a0]{2,}/g,' ').replace(/[ \u00a0]+$/,''):t;
  root.querySelectorAll('p').forEach(p=>{
    const b=p.querySelector('b.sp');
    const t=p.dataset.t!=null&&p.dataset.t!==''?+p.dataset.t:null;
    if(b){
      const name=b.textContent.replace(/:\s*$/,'');
      out.push({speaker:name,text:tmFix(p,p.textContent.slice(b.textContent.length).replace(/^[\s ]+/,'')),t});
    }else out.push({speaker:null,text:tmFix(p,p.textContent.replace(/^[\s ]+/,'')),t,tag:p.classList.contains('tagline')||isNoteText(p.textContent),
      h:p.classList.contains('h1')?1:p.classList.contains('h2')?2:p.classList.contains('h3')?3:0});
  });
  return inheritSpeakers(out);
}
export const plainOf=paras=>paras.map(p=>p.speaker?p.speaker+':\t'+p.text:p.text).join('\n');

// התוכן שמולו לומדים: בלי שורות "מדברים יחד"
export function finalContentOf(paras,settings){
  const cross=(settings.params&&settings.params.crossText)||DEFAULT_PARAMS.crossText;
  return paras.filter(p=>p.text.trim()!==cross).map(p=>p.text).join(' ');
}

/* למידה מהעריכות. בפעם הראשונה מול הבסיס, ואחר כך רק השינויים החדשים.
   מחזיר {msg, learnedFrom} */
// תיקוני דוברים: לפי תמונת המצב של הזיהוי החכם אם יש, ואחרת לפי הטקסט הגולמי
function spFixesOf(raw,snap,paras){
  const a=snap?snapCorrections(snap,paras):[];
  const b=raw?speakerCorrections(speakerLines(raw),paras):[];
  const seen=new Set(a.map(fixKey));return [...a,...b.filter(f=>!seen.has(fixKey(f)))];
}
export async function learnEdits({rules,settings,baseline,learnedFrom,paras,name,raw,snap}){
  await loadDict();   // בלי המילון הכללים לא מנורמלים לתחילית, וההודעה על מה ייתוקן לבד לא מדויקת
  const finalContent=finalContentOf(paras,settings);
  const incremental=learnedFrom!=null&&learnedFrom!=='';
  const base=incremental?learnedFrom:baseline;
  if(!base)return {msg:'אין נוסח בסיס ללמוד ממנו.',learnedFrom:learnedFrom||null,none:true};
  if(incremental&&base===finalContent)return {msg:'אין עריכות חדשות מאז הלמידה האחרונה.',learnedFrom,none:true};
  let L=learnFromPair(base,finalContent,rules,numStylesOf(settings).after);
  let ns=mergeNumStyles(settings,L.numStyles);
  // פיסוק: איפה הוספת או הסרת פסיק/נקודה, לפי המילים שסביב
  let pu=learnPunct(base,finalContent,settings.punct&&settings.punct.stats);
  // אישור לפני למידה: כלום לא נכנס לזיכרון בלי שליאת אישרה (ברירת מחדל: למידה אוטומטית; חלון אישור רק עם settings.learnConfirm=true)
  let rejectedNow=[];let spOk=[];
  if(settings.learnConfirm===true){
    const prop=buildProposal(L,rules,settings.learnRejected,{punct:pu.changed,nums:ns?ns.msg:''});
    // תיקוני דוברים: מה שהזיהוי החכם שייך לאדם אחד וליאת העבירה לאחר
    let spNew=[];
    try{
      const known=new Set([...(settings.spFixes||[]).map(fixKey),...(settings.learnRejected||[])]);
      spNew=spFixesOf(raw,snap,paras).filter(f=>!known.has(fixKey(f)));
    }catch(e){spNew=[];}
    prop.spfix=spNew;prop.spgroups=confusions(spNew);
    if(spNew.length)prop.empty=false;
    if(!prop.empty){
      const ans=await askLearn(prop);
      if(ans===null)return {msg:'לא למדתי כלום, בחרת לא ללמוד כרגע. התיקונים נשארים בעבודה, ואפשר ללמוד מהם בסיום או בייצוא.',learnedFrom:learnedFrom||null,none:true,cancelled:true};
      if(ans){const r=applyApproval(L,prop,ans);L=r.L;rejectedNow=r.rejected;
        // תיקוני דוברים לפי הקבוצה (מי הוחלף במי): מאושרת = כל התיקונים שלה נשמרים, אחרת נדחית
        const okG=new Set(ans.spApproved||[]);
        spOk=spNew.filter(f=>okG.has(f.was+'>'+f.now));
        rejectedNow=[...rejectedNow,...spNew.filter(f=>!okG.has(f.was+'>'+f.now)).map(fixKey)];
if(!ans.punct)pu={stats:settings.punct&&settings.punct.stats||{},changed:0};if(!ans.nums)ns=null;}
    }
  }
  if(settings.learnConfirm!==true&&(raw||snap)){try{const known=new Set([...(settings.spFixes||[]).map(fixKey),...(settings.learnRejected||[])]);spOk=spFixesOf(raw,snap,paras).filter(f=>!known.has(fixKey(f)));}catch(e){}}
  const patch={...(pu.changed?{punct:{...(settings.punct||{}),stats:pu.stats}}:{}),...(rejectedNow.length?{learnRejected:mergeRejected(settings.learnRejected,rejectedNow)}:{}),...(spOk.length?{spFixes:mergeSpFixes(settings.spFixes,spOk)}:{})};
  // כמה עבודות שונות תיקנו כל כלל (תיקון אוטומטי רק אחרי שתיים)
  {
    const existing=new Set(rules.map(r=>ruleKey(r.wrong,r.right)));
    const keys=[...new Set([...Object.keys(L.fixed||{}),...L.candidates.map(c=>ruleKey(c.wrong,c.right))])];
    patch.ruleJobs=bumpJobs(settings.ruleJobs,keys,existing,name,new Set([...existing,...keys]));
  }
  const settingsPatch=Object.keys(patch).length?patch:null;
  if(incremental){const k2={};L.candidates.forEach(c=>{const k=c.wrong+'\u0001'+c.right;if(L.kept[k])k2[k]=L.kept[k];});L.kept=k2;}
  const s=await saveLearning(rules,L,'edit');
  await saveJob({name:name||null,kind:'edit',raw:incremental?null:raw,baseline:base,final:plainOf(paras),
    summary:{...s,changed:L.stats.changed,incremental}});
  const th=withJobs({...DEFAULT_LEARN,...Object.fromEntries(['autoConf','autoMin','flagConf'].filter(k=>settings[k]!=null).map(k=>[k,+settings[k]]))},{...settings,ruleJobs:patch.ruleJobs||settings.ruleJobs});
  const items=[...learnedItems(s.changes||[],th,isWord),...(pu.changed?punctItems(settings.punct&&settings.punct.stats,pu.stats):[])];
  return {msg:`נשמר בזיכרון: ${s.added} טעויות חדשות נלמדו, ${s.confirmed} תיקונים חיזקו טעויות מוכרות.`+(ns?' '+ns.msg:'')+(pu.changed?` נקלטו ${pu.changed} תיקוני פיסוק.`:'')+(L.skipped&&L.skipped.length?` לא נלמדו ${L.skipped.length} תיקונים שנראים כניסוח מחדש ולא כתיקון כתיב (למשל: ${L.skipped.slice(0,3).join(' | ')}).`:''),learnedFrom:finalContent,numStyles:ns,settingsPatch,items};
}

export function fmtTime(sec,withHours){
  if(sec==null||!isFinite(sec))return '--:--';
  sec=Math.max(0,Math.floor(sec));
  const h=Math.floor(sec/3600),m=Math.floor(sec/60)%60,s=sec%60;
  const p=n=>String(n).padStart(2,'0');
  return (h||withHours)?`${p(h)}:${p(m)}:${p(s)}`:`${p(m)}:${p(s)}`;
}

// תאריך מתוך שם קובץ: "2023-03-07_11-24-30_אבא", "20230307_112430", "דיון 2.12.26", "7-3-2023"
const okDate=(y,mo,d)=>mo>=1&&mo<=12&&d>=1&&d<=31&&y>=1990&&y<=2100;
const isoOf=(y,mo,d)=>`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
export function dateFromName(name){
  const s=String(name||'');let m;
  // שנה קודם: 2023-03-07, 2023_03_07, 2023.03.07, 20230307
  if((m=s.match(/(?<!\d)(\d{4})[._-](\d{1,2})[._-](\d{1,2})(?!\d)/))&&okDate(+m[1],+m[2],+m[3]))return isoOf(+m[1],+m[2],+m[3]);
  if((m=s.match(/(?<!\d)(20\d{2}|19\d{2})(\d{2})(\d{2})(?!\d)/))&&okDate(+m[1],+m[2],+m[3]))return isoOf(+m[1],+m[2],+m[3]);
  // יום קודם: 2.12.26, 07-03-2023
  if(!(m=s.match(/(?<!\d)(\d{1,2})[._-](\d{1,2})[._-](\d{2}|\d{4})(?!\d)/)))return null;
  const d=+m[1],mo=+m[2];let y=+m[3];if(y<100)y+=2000;
  if(d<1||d>31||mo<1||mo>12)return null;
  return isoOf(y,mo,d);
}
// שעה מתוך שם קובץ, צמודה לתאריך: "2023-03-07_11-24-30" -> "11:24"; "20230307_112430" -> "11:24"
export function timeFromName(name){
  const s=String(name||'');let m;
  const ok=(h,mi)=>h<=23&&mi<=59?`${String(h).padStart(2,'0')}:${String(mi).padStart(2,'0')}`:null;
  if((m=s.match(/(?<!\d)\d{4}[._-]\d{1,2}[._-]\d{1,2}[ _T-]+(\d{1,2})[-.:_h](\d{2})(?:[-.:_]\d{2})?(?!\d)/)))return ok(+m[1],+m[2]);
  if((m=s.match(/(?<!\d)(?:20|19)\d{6}[ _T-]+(\d{2})(\d{2})(?:\d{2})?(?!\d)/)))return ok(+m[1],+m[2]);
  if((m=s.match(/(?<!\d)\d{1,2}[._-]\d{1,2}[._-]\d{2,4}[ _T-]+(\d{1,2})[-.:_h](\d{2})(?!\d)/)))return ok(+m[1],+m[2]);
  return null;
}
export const isoToHeb=iso=>{if(!iso)return '';const [y,m,d]=iso.split('-');return `${d}.${m}.${y.slice(2)}`;};

/* "מה המערכת למדה": מה ישתנה בתמליל הבא בעקבות העבודה הזו.
   now: auto (יתוקן לבד), flag (יסומן לבדיקה), off (עוד לא מספיק). became: הכלל עלה מדרגה עכשיו */
export function learnedItems(changes,th=DEFAULT_LEARN,isWord=null){
  const rank={off:0,flag:1,auto:2,manual:2};
  // מילה בודדת שהיא מילה תקינה בעברית לא מסומנת לבדיקה בכלל (ראו makeLearnFn), אז היא נחשבת "עוד לא"
  const quiet=(r,a)=>a==='flag'&&isWord&&!/\s/.test(r.wrong)&&isWord(r.wrong)===true;
  return changes.map(c=>{
    let now=ruleAction(c.after,th),was=c.before?ruleAction(c.before,th):'off';
    const valid=quiet(c.after,now);if(valid)now='off';
    if(c.before&&quiet(c.before,was))was='off';
    return {wrong:c.wrong,right:c.right,now,was,isNew:!c.before,became:rank[now]>rank[was],valid,
      fixed:c.after.fixed||0,left:now==='auto'?0:Math.max(1,(th.autoMin||2)-(c.after.fixed||0))};
  }).sort((a,b)=>(b.became-a.became)||(rank[b.now]-rank[a.now])||(b.fixed-a.fixed));
}

/* תצוגה מקדימה של מה שיילמד מהעריכות עד עכשיו, בלי לשמור כלום */
export async function previewLearning({rules,settings,baseline,learnedFrom,paras}){
  await loadDict();
  const incremental=learnedFrom!=null&&learnedFrom!=='';
  const base=incremental?learnedFrom:baseline;
  if(!base)return [];
  const L=learnFromPair(base,finalContentOf(paras,settings),rules,numStylesOf(settings).after);
  const byKey=new Map(rules.map(r=>[ruleKey(r.wrong,r.right),r]));
  const th=withJobs({...DEFAULT_LEARN,...Object.fromEntries(['autoConf','autoMin','flagConf'].filter(k=>settings[k]!=null).map(k=>[k,+settings[k]]))},settings);
  const changes=L.candidates.map(c=>{
    const k=ruleKey(c.wrong,c.right),ex=byKey.get(k);
    const after={...(ex||{wrong:c.wrong,right:c.right,source:'edit',mode:'learn',kept:L.kept[k]||0,contexts:{}}),fixed:((ex&&ex.fixed)||0)+c.count};
    return {wrong:c.wrong,right:c.right,before:ex||null,after};
  });
  const pu=learnPunct(base,finalContentOf(paras,settings),settings.punct&&settings.punct.stats);
  return [...learnedItems(changes,th,isWord),...(pu.changed?punctItems(settings.punct&&settings.punct.stats,pu.stats):[])];
}
