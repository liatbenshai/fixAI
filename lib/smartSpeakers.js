'use client';
// זיהוי דוברים חכם: שולח את התמליל בחלקים ל-Claude (app/api/speakers) עם הדוברים, התפקידים,
// סוג השיחה, דף המקליט וההרגלים שנלמדו, ומקבל לכל פסקה מי אמר אותה ולמה.
import {parseLines,tsSeconds} from './engine.js';
import {alignSheet,sheetStretches,normW} from './recorderSheet.js';
import {genderOfDesc,templateOf} from './convTemplates.js';
import {genderOfRole} from './speakerHints.js';
import {postJson} from './postJson.js';
import {fillByLabel} from './labelFill.js';
import {turnFill,turnWhy,wc} from './turnFill.js';
import {orderAlign} from './orderAlign.js';

const CHUNK=140,BEFORE=8;
const fmt=s=>s==null?'':Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');

// הפסקאות עם דובר, וכל אחת עם מספר השורה שלה בטקסט הגולמי
export function speakerLines(raw){
  const rawLines=raw.split('\n');
  const out=[];
  rawLines.forEach((line,li)=>{
    const p=parseLines(line)[0];
    if(p&&p.speaker)out.push({li,speaker:p.speaker,content:p.content,t:tsSeconds(line)});
  });
  return out;
}
// רשימת האנשים כפי שנשלחת ל-Claude
export function peopleOf(client,sheet){
  return client.filter(c=>c.name&&c.name.trim()).map(c=>{
    const sp=sheet&&sheet.people?sheet.people.find(p=>p.name===c.name.trim()||(c.full&&c.full.includes(p.name))):null;
    return {name:c.name.trim(),full:(c.full||'').trim(),role:(c.role||'').trim()||(sp&&sp.role)||'',label:(c.label||'').trim(),
      gender:c.gender||genderOfRole(c.role)||genderOfDesc(c.desc),desc:(c.desc||'').trim(),order:c.order?+c.order:0,addr:sp&&sp.addr||''};
  });
}
// בדיקת דף המקליט בלי Claude: כמה שורות בדף, כמה קצרות, כמה נמצאו בטקסט, וכמה נפלו כי השם לא תואם לאף אדם
export function sheetReport(lines,people,sheet){
  const aligned=sheet&&sheet.rows&&sheet.rows.length?alignSheet(lines,sheet).map(a=>({...a,p:personIdx(people,a.name)})):[];
  const sheetInfo=sheet&&sheet.rows?{rows:sheet.rows.length,named:sheet.rows.filter(r=>r.name).length,short:sheet.rows.filter(r=>r.name&&normW(r.words).length<3).length,aligned:aligned.length,kept:aligned.filter(a=>a.p>=0).length,noPerson:aligned.filter(a=>a.p<0).length,badNames:[...new Set(aligned.filter(a=>a.p<0).map(a=>a.name))].slice(0,5)}:null;
  return {aligned,sheetInfo};
}
// יישור סדר הדף מול הפסקאות. known: [{p,sure}|null] לכל פסקה. מחזיר {fill,rowsP,rowName}
export const ORDER_MAXDIST=8;
export function orderFillFor(lines,people,sheet,anchors,known){
  if(!sheet||!sheet.rows||!sheet.rows.length)return {fill:[],rowsP:[]};
  const rowsP=[],map={},rowName=[];
  sheet.rows.forEach((r,ri)=>{if(!r.name)return;const p=personIdx(people,r.name);if(p<0)return;map[ri]=rowsP.length;rowsP.push(p);rowName.push(r.name);});
  const anchorAt={};(anchors||[]).forEach(a=>{if(a.row!=null&&map[a.row]!=null&&a.score>=0.6)anchorAt[a.i]=map[a.row];});
  if(rowsP.length<2)return {fill:[],rowsP,rowName};
  const r=orderAlign({labels:lines.map(l=>l.speaker),known,rowsP,anchorAt});
  return {fill:r.fill,rowsP,rowName};
}
// שם בדף המקליט -> מספר האדם ברשימה
export function personIdx(people,name){
  const n=String(name||'').trim();if(!n)return -1;
  let i=people.findIndex(p=>p.name===n||p.full===n);if(i>=0)return i;
  i=people.findIndex(p=>(p.full||p.name).includes(n)||n.includes(p.name));
  if(i>=0)return i;
  // שם משפחה בלבד תואם לאדם אחד ברשימה ("הילה מירון" מול "גב' ה. מירון"), ורק כשהוא חד-משמעי
  const last=w=>String(w||'').replace(/["'׳״.]/g,'').trim().split(/\s+/).pop();
  const ln=last(n);if(ln.length<3)return -1;
  const hits=people.map((p,k)=>[k,last(p.full||p.name)]).filter(x=>x[1]===ln);
  return hits.length===1?hits[0][0]:-1;
}

/* מריץ את הזיהוי. מחזיר {assign:[{li, from, p, sure, why, mixed, anchor}], people, cost}
   onStep(done,total) לעדכון התקדמות */
export async function runSmart({raw,...o}){return runSmartLines({lines:speakerLines(raw),...o});}
// lines: [{speaker, content, t}] (מהפלט הגולמי, או מהפסקאות במסך העבודה)
// pins: {[אינדקס פסקה]: מספר אדם} - תיקונים ידניים של המתמללת. הם קבועים, נשלחים ל-Claude כעוגנים והוא מפיץ אותם לשאר הפסקאות לפי הקשר
export async function runSmartLines({lines,client,ctx,sheet,habits,fixes,folder,onStep,pins}){
  const people=peopleOf(client,sheet);
  if(people.length<2)throw new Error('צריך למלא בשלב 2 לפחות שני דוברים (שם, ואם אפשר גם תפקיד או קשר).');
  if(!lines.length)throw new Error('לא נמצאו בפלט שורות עם דובר.');
  const {aligned,sheetInfo}=sheetReport(lines,people,sheet);
  const anchors=aligned.filter(a=>a.p>=0);
  const stretches=sheet&&sheet.rows&&anchors.length?sheetStretches(anchors,sheet,40,lines.length):[];
  const pinAt=pins||{};
  Object.entries(pinAt).forEach(([i,p])=>{if(lines[i]&&p>=0&&p<people.length)anchors.push({i:+i,p,at:0,words:lines[i].ver?'(דובר מאומת: המתמללת מזהה את הקול, ודאי ובלתי ניתן לשינוי)':'(תיקון ידני של המתמללת, נכון בוודאות)',name:people[p].name,ver:!!lines[i].ver});});
  const result=new Array(lines.length).fill(null);
  const stats={};   // תווית התוכנה -> כמה פעמים לכל אדם
  let usage={in:0,out:0};
  const chunks=Math.ceil(lines.length/CHUNK);
  for(let c=0;c<chunks;c++){
    onStep&&onStep(c,chunks);
    const a=c*CHUNK,b=Math.min(lines.length,a+CHUNK);
    const part=lines.slice(a,b).map((l,k)=>({i:a+k,sp:l.speaker,t:fmt(l.t),text:l.content.slice(0,1200)}));
    const st=Math.max(0,a-BEFORE);
    const before=lines.slice(st,a).map((l,k)=>{const r=result[st+k];return {who:r&&r.p>=0?people[r.p].name:l.speaker,text:l.content.slice(0,300)};});
    const labelStats=Object.entries(stats).map(([lab,m])=>lab+' -> '+Object.entries(m).sort((x,y)=>y[1]-x[1]).slice(0,2).map(([p,n])=>people[p].name+' ('+n+')').join(', ')).join('; ');
    const j=await postJson('/api/speakers',{
      mode:'identify',people,lines:part,ctx:{...(ctx||{}),template:(ctx&&ctx.template)||(templateOf(ctx&&ctx.type)||{}).id||''},folder,habits,fixes,before,labelStats,
      stretches:stretches.filter(x=>x.to>=a&&x.from<b),
      anchors:anchors.filter(x=>x.i>=a&&x.i<b).map(x=>({i:x.i,name:people[x.p].name,mid:x.at>2,words:x.words,ver:!!x.ver}))});
    if(j.usage){usage.in+=j.usage.in||0;usage.out+=j.usage.out||0;}
    (j.assign||[]).forEach(x=>{
      if(x.i<a||x.i>=b)return;
      const p=Number.isInteger(x.p)&&x.p>=0&&x.p<people.length?x.p:-1;
      result[x.i]=pinAt[x.i]!=null&&pinAt[x.i]<people.length?{p:+pinAt[x.i],sure:true,why:lines[x.i].ver?'דובר מאומת':'שינית ידנית',mixed:false,mine:true,ver:!!lines[x.i].ver}:{p,sure:!!x.sure,why:x.why||'',mixed:!!x.mixed};
      if(p>=0&&x.sure){const s=stats[lines[x.i].speaker]||(stats[lines[x.i].speaker]={});s[p]=(s[p]||0)+1;}
    });
  }
  onStep&&onStep(chunks,chunks);
  // פסקה מאומתת לא תלויה בתשובת Claude: האימות קובע, גם אם הפסקה חסרה בתשובה
  lines.forEach((l,i)=>{if(l.ver&&pinAt[i]!=null&&pinAt[i]<people.length&&!(result[i]&&result[i].ver))result[i]={p:+pinAt[i],sure:true,why:'דובר מאומת',mixed:false,mine:true,ver:true};});
  /* דף המקליט הוא עוגן קבוע: פסקה שהמילים הראשונות שלה תואמות שורה בדף (כמעט במלואן, והדובר מתחיל בתחילתה)
     שייכת לדובר שרשום בדף, גם אם Claude חשב אחרת. הפסקאות ששינית ידנית או אימתת לא נוגעים בהן */
  anchors.forEach(a=>{
    if(a.score==null||a.score<0.8||a.at>2||pinAt[a.i]!=null)return;
    const r=result[a.i];if(r&&r.mine)return;
    if(r&&r.p===a.p){result[a.i]={...r,sure:true,why:r.why||'דף המקליט: "'+(a.words||'')+'"'};return;}
    result[a.i]={p:a.p,sure:true,why:'דף המקליט: "'+(a.words||'')+'"',mixed:false,sheet:true};
  });
  /* תיקונים ידניים עקביים על אותה תווית של התוכנה (Speaker 2 -> שלומית, לפחות פעמיים ובלי סתירה):
     פסקאות בלי ראיה אחרת עם אותה תווית מקבלות את אותו אדם, לא בטוח (פס צהוב), עם ההסבר */
  if(Object.keys(pinAt).length){
    const byLabel={};
    Object.entries(pinAt).forEach(([i,p])=>{const l=lines[i]&&lines[i].speaker;if(!l)return;const m=byLabel[l]||(byLabel[l]={});m[p]=(m[p]||0)+1;});
    const map={};
    Object.entries(byLabel).forEach(([l,m])=>{const e=Object.entries(m).sort((a,b)=>b[1]-a[1]);const tot=e.reduce((s,x)=>s+x[1],0);
      if(e[0][1]>=2&&e[0][1]/tot>=0.8)map[l]={p:+e[0][0],n:e[0][1]};});
    lines.forEach((l,i)=>{const r=result[i];const mp=map[l.speaker];
      if(!mp||pinAt[i]!=null||(r&&r.p>=0))return;
      result[i]={p:mp.p,sure:false,why:'אותה תווית ('+l.speaker+') כמו '+mp.n+' תיקונים ידניים שלך, בלי ראיה אחרת בפסקה',mixed:false};});
  }
  // פסקאות בלי ראיה: אם התווית של התוכנה הוכחה כשייכת לאדם אחד בפסקאות אחרות, משלימים אותו (צהוב)
  fillByLabel(lines,result);
  // סדר הדוברים מדף המקליט: הרצף הזול ביותר מול הפסקאות, לפסקאות שעדיין בלי שיוך ובקרבת פסקה ידועה שמסכימה איתו
  try{
    const known=lines.map((l,i)=>{const r=result[i];return r&&r.p>=0?{p:r.p,sure:!!r.sure&&!r.byLabel}:null;});
    const of=orderFillFor(lines,people,sheet,aligned,known);
    of.fill.forEach(f=>{
      if(result[f.i]&&result[f.i].p>=0)return;
      if(f.dist>ORDER_MAXDIST||!people[f.p])return;
      result[f.i]={p:f.p,sure:false,why:'לפי סדר הדוברים בדף המקליט (שורה '+(f.row+1)+': '+people[f.p].name+'). לבדוק בקול',mixed:false,byOrder:true};
    });
  }catch(e){}
  // תווית שמערבבת כמה אנשים: ההצעה הצהובה מציינת גם מי עוד סביר, כדי שהבדיקה תהיה מהירה
  lines.forEach((l,i)=>{const r=result[i];if(r&&r.byLabel&&r.alt&&r.alt.length){const nm=r.alt.map(x=>people[x]&&people[x].name).filter(Boolean);if(nm.length)r.why+='. התווית הזו שייכת לפעמים גם ל'+nm.join(' ול')+', אז כדאי לבדוק';}});
  // היגיון דו-שיח והעברת רשות דיבור, רק לפסקאות שעדיין בלי שיוך, תמיד צהוב
  try{
    const ps=lines.map((l,i)=>{const r=result[i];return r&&r.p>=0?r.p:-1;});
    turnFill(ps,lines.map(l=>wc(l.content)),lines.map(l=>l.content)).forEach(t=>{
      if(ps[t.i]>=0||!people[t.p])return;
      result[t.i]={p:t.p,sure:false,why:turnWhy(t,people[t.was]?people[t.was].name:''),mixed:false,byTurn:true};
    });
  }catch(e){}
  const anchorAt={};anchors.forEach(x=>{anchorAt[x.i]=x;});
  const assign=lines.map((l,i)=>{
    const r=result[i]||{p:-1,sure:false,why:'',mixed:false};
    const an=anchorAt[i];
    return {li:l.li,from:l.speaker,text:l.content,t:l.t,...r,anchor:an?people[an.p].name:''};
  });
  // עלות משוערת (Opus 5.5: 4$ למיליון מילים-אסימונים בקלט, 20$ בפלט), בשקלים
  const cost=(usage.in*4+usage.out*20)/1e6*3.7;
  return {assign,people,anchors:anchors.length,sheetInfo,sheetRows:sheet&&sheet.rows?sheet.rows.length:0,cost};
}

// תווית בטוחה לשורה בטקסט הגולמי (בלי נקודתיים, פסיקים וסוגריים, עד 4 מילים)
export const safeLabel=n=>String(n).replace(/[:,.?!\[\]()]/g,' ').replace(/\s+/g,' ').trim().split(' ').slice(0,4).join(' ');
/* כותב מחדש את הפלט הגולמי עם הדובר שנבחר לכל פסקה. פסקה בלי החלטה נשארת עם התווית של התוכנה */
export function applyToRaw(raw,assign,people){
  const rawLines=raw.split('\n');
  assign.forEach(a=>{
    if(a.p<0)return;
    const line=rawLines[a.li];const k=line.indexOf(a.from);if(k<0)return;
    rawLines[a.li]=line.slice(0,k)+safeLabel(people[a.p].name)+line.slice(k+a.from.length);
  });
  return rawLines.join('\n');
}
// שורות השיוך (שלב 4) אחרי הזיהוי: כל אדם ממופה לעצמו
export function rowsForPeople(people){
  return Object.fromEntries(people.map(p=>[safeLabel(p.name),{name:p.name,gender:p.gender||''}]));
}
