// אבחון טעויות זיהוי דוברים, בלי קריאות ל-Claude: על תוצאה שמורה של בדיקה (snap) מול הנוסח הסופי של העבודה.
// כל פסקה שגויה מקבלת סיבה אחת (לפי סדר עדיפות), ולכל סיבה יש ספירה, דוגמאות ופתרון מוצע.
import {pairSnap,hashOf} from './spSnap.js';
import {runFill} from './runFill.js';
import {turnFill} from './turnFill.js';
import {normW,alignSheet} from './recorderSheet.js';
import {orderFillFor,personIdx} from './smartSpeakers.js';

const GENERIC=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
const nm=s=>String(s||'').replace(/\s+/g,' ').trim();
export const CAUSES={
  weakMatch:{label:'התאמה לא אמינה (פסקה של מילה או שתיים)',fix:'זו בעיית מדידה ולא של הזיהוי: לא לספור פסקאות כאלה, או להצמיד לפי זמן.'},
  merged:{label:'איחוד שורות: בסופי פסקה אחת, והמערכת שייכה את חלקיה לאנשים שונים',fix:'לא לשנות את הזיהוי. בפסקה מאוחדת לסמן את הפסקה לבדיקה, או למדוד לפי השורה הראשונה בלבד.'},
  fillMixed:{label:'הושלם לפי תווית שמערבבת כמה אנשים',fix:'להפסיק להשלים לפי תווית כשהיא מערבבת (לפי מה שהוכח בשאר העבודה), ולהשאיר ריק.'},
  fill:{label:'הושלם לפי תווית (התווית נראית תקינה, הפסקה הזו חריגה)',fix:'להשלים רק פסקאות ארוכות, ופסקה קצרה להשאיר ריקה או צהובה.'},
  sheet:{label:'שיוך לפי דף המקליט שגוי',fix:'לבדוק את מפת המספרים בדף (מספר דובר ← שם), או את ההתאמה של הפסקה לשורה בדף.'},
  prev:{label:'הוצמדה לדובר של הפסקה הקודמת (החלפת דובר לא זוהתה)',fix:'להוסיף להנחיה: אחרי שאלה או פנייה, ההחלפה כמעט תמיד מתרחשת. לא להמשיך את הדובר הקודם בלי ראיה.'},
  next:{label:'הוצמדה לדובר של הפסקה הבאה (החלפה מוקדמת מדי)',fix:'סימן להסטת גבול בין דוברים: לבדוק שורות קצרות ב"מעברים".'},
  labelMixed:{label:'תווית התוכנה מערבבת כמה אנשים, והזיהוי הלך אחריה',fix:'להוריד משקל של התווית בתווית שמערבבת, ולדרוש ראיה בטקסט.'},
  addr:{label:'פנייה בשם שהובנה לא נכון (הנימוק מצטט פנייה)',fix:'להבהיר בהנחיה: הנפנה הוא הדובר הבא, לא מי שפונה, ובפנייה בגוף שלישי אין ראיה.'},
  short:{label:'פסקה קצרה (תשובה, הסכמה, "כן")',fix:'בפסקה קצרה בלי ראיה להשאיר צהוב או ריק, ולקבוע לפי מבנה השיחה בלבד.'},
  other:{label:'סיבה אחרת (לא סווגה)',fix:'לבדוק בדוגמאות.'},
};
const causeOrder=['weakMatch','merged','fillMixed','fill','sheet','prev','next','labelMixed','addr','short','other'];

/* בדיקה חינמית של יישור סדר הדף: על תמונת המצב השמורה (מי הוחלט בוודאות או בצהוב, בלי השלמות לפי תווית), מול הנוסח הסופי.
   lines: שורות הגולמי של העבודה (באותו סדר של התמונה), sheet: דף המקליט */
export function orderSim(snap,paras,lines,sheet){
  try{
    const a=snap.a,names=snap.n;
    if(!sheet||!sheet.rows)return {skip:'אין דף מקליט'};
    // התמונה השמורה מדלגת על שורות בלי טקסט ממשי (כמו שבנייתה עושה), לכן מסננים את שורות הגולמי באותו אופן
    const allLines=lines||[];
    if(allLines.length!==a.length)lines=allLines.filter(l=>hashOf(l.content)&&String(l.speaker||'').trim());
    if(!lines||lines.length!==a.length)return {skip:'מספר השורות בגולמי ('+allLines.length+') שונה מהתמונה השמורה ('+a.length+')'};
    const people=names.map(n=>({name:n,full:n}));
    const known=a.map(r=>{const p=r[1];if(GENERIC.test(names[p])||r[4]===3||!r[4])return null;return {p,sure:r[4]===1};});
    const anchors=alignSheet(lines,sheet).map(x=>({...x,p:personIdx(people,x.name)})).filter(x=>x.p>=0);
    const of=orderFillFor(lines,people,sheet,anchors,known);
    const truth=new Map();pairSnap(snap,paras).forEach(x=>truth.set(x.k,x.now));
    const B=[[2,0,0],[5,0,0],[8,0,0],[15,0,0],[1e9,0,0]];let all={n:0,ok:0},lab={n:0,ok:0},ord={n:0,ok:0};
    of.fill.forEach(f=>{
      if(!truth.has(f.i))return;
      const ok=names[f.p]===truth.get(f.i);
      for(const b of B){if(f.dist<=b[0]){b[1]++;if(ok)b[2]++;break;}}
      all.n++;if(ok)all.ok++;
      if(a[f.i][4]===3){lab.n++;if(names[a[f.i][1]]===truth.get(f.i))lab.ok++;ord.n++;if(ok)ord.ok++;}
    });
    return {byDist:B.map(b=>({max:b[0]>1e8?null:b[0],n:b[1],ok:b[2]})),all,labelFilled:{n:lab.n,labelOk:lab.ok,orderOk:ord.ok},anchors:anchors.length,rows:of.rowsP.length};
  }catch(e){return {skip:'שגיאה: '+e.message};}
}
export function diagnose(snap,paras){
  const all=pairSnap(snap,paras).filter(x=>!x.fixed);
  const assigned0=all.filter(x=>!GENERIC.test(x.was));
  // שורות גולמיות שהתאחדו לפסקה סופית אחת נספרות פעם אחת (אם אחת מהן שגויה, זו שנספרת); byQ נבנה לפני כן, כדי לזהות איחוד
  const pickQ=new Map();all.forEach(x=>{const c=pickQ.get(x.q);if(!c||(c.was===c.now&&x.was!==x.now))pickQ.set(x.q,x);});
  const dedupe=a=>a.filter(x=>pickQ.get(x.q)===x);
  const assigned=dedupe(assigned0);
  const unassigned=dedupe(all.filter(x=>GENERIC.test(x.was)));
  // לכל תווית תוכנה: מי הדובר הסופי בפועל, ובאיזה אחוז
  const labStat={};
  all.forEach(x=>{const l=x.lab||'';const m=labStat[l]||(labStat[l]={n:0,by:{}});m.n++;m.by[x.now]=(m.by[x.now]||0)+1;});
  Object.values(labStat).forEach(m=>{const e=Object.entries(m.by).sort((a,b)=>b[1]-a[1]);m.top=e[0][0];m.share=e[0][1]/m.n;m.people=e.length;});
  const mixed=l=>{const m=labStat[l||''];return !!m&&m.n>=8&&m.share<0.85;};
  // פסקה סופית שמכילה כמה שורות גולמיות עם שיוך שונה
  const byQ={};assigned0.forEach(x=>{(byQ[x.q]||(byQ[x.q]=new Set())).add(x.was);});
  const wrongList=[];const count={};const ex={};const wrong=assigned.filter(x=>x.was!==x.now);
  const freq={};assigned.forEach(x=>{freq[x.was]=(freq[x.was]||0)+1;});
  const topPerson=Object.entries(freq).sort((a,b)=>b[1]-a[1])[0];
  wrong.forEach(x=>{
    let c;
    if(x.len<=2)c='weakMatch';
    else if(byQ[x.q]&&byQ[x.q].size>1)c='merged';
    else if(x.cat===3)c=mixed(x.lab)?'fillMixed':'fill';
    else if(/דף המקליט/.test(x.why))c='sheet';
    else if(x.was===x.prevSp)c='prev';
    else if(x.was===x.nextSp)c='next';
    else if(mixed(x.lab))c='labelMixed';
    else if(/פנו|פנייה|פנית|בשם/.test(x.why))c='addr';
    else if(x.len<=3)c='short';
    else c='other';
    count[c]=(count[c]||0)+1;wrongList.push({...x,cause:c});
    const l=ex[c]||(ex[c]=[]);if(l.length<3)l.push({text:String(x.text).split(/\s+/).filter(Boolean).slice(0,12).join(' '),was:x.was,now:x.now,why:x.why,cat:x.cat});
  });
  const causes=causeOrder.filter(c=>count[c]).map(c=>({id:c,...CAUSES[c],n:count[c],examples:ex[c]})).sort((a,b)=>b.n-a.n);
  // פסקאות בלי שיוך: כמה מהן היו נפתרות לפי התווית אילו התווית הייתה נקייה (תקרה תיאורטית, לפי הנוסח הסופי)
  let fixable=0;unassigned.forEach(x=>{const m=labStat[x.lab||''];if(m&&m.share>=0.85&&m.top===x.now)fixable++;});
  const fillAll=assigned.filter(x=>x.cat===3);
  const fillShort=fillAll.filter(x=>x.len<13);
  const fillStats={total:fillAll.length,ok:fillAll.filter(x=>x.was===x.now).length,shortN:fillShort.length,shortOk:fillShort.filter(x=>x.was===x.now).length};
  // מה היה קורה עם השלמה לפי רצף (אותה תווית צמודה): על תמונת המצב השמורה, מול הנוסח הסופי
  let runSim=null;
  try{
    const a=snap.a,names=snap.n;
    const labs=a.map(r=>(snap.l&&r[6]!=null?snap.l[r[6]]:''));
    const ps=a.map(r=>GENERIC.test(names[r[1]])?-1:r[1]);
    const rf=runFill(labs,ps);
    const truth=new Map();pairSnap(snap,paras).forEach(x=>truth.set(x.k,x.now));
    let n=0,ok=0;rf.fill.forEach((p,i)=>{if(p>=0&&truth.has(i)){n++;if(names[p]===truth.get(i))ok++;}});
    runSim={n,ok,unassigned:ps.filter(p=>p<0).length};
  }catch(e){runSim=null;}
  // היגיון דו-שיח והעברת רשות: על פסקאות בלי שיוך בתמונת המצב, מול הנוסח הסופי
  let turnSim=null;
  try{
    const a=snap.a,names=snap.n;
    const ps=a.map(r=>GENERIC.test(names[r[1]])?-1:r[1]);
    const pr=pairSnap(snap,paras),truth=new Map(),tx=[];pr.forEach(x=>{truth.set(x.k,x.now);tx[x.k]=x.text;});
    const tf=turnFill(ps,a.map(r=>r[2]||0),tx);
    const by={dialog:{n:0,ok:0},handover:{n:0,ok:0}};
    tf.forEach(t=>{if(truth.has(t.i)){const b=by[t.rule];b.n++;if(names[t.p]===truth.get(t.i))b.ok++;}});
    turnSim={...by,unassigned:ps.filter(p=>p<0).length};
  }catch(e){turnSim=null;}
  // למה פסקאות נשארות בלי שיוך: לפי אורך, לפי מצב התווית, ולפי השכנות. לכל קבוצה: כמה, וכמה מהן "הדובר הסופי" הוא מי שהתווית או השכן מציעים
  const bk=[[1,2,'1-2 מילים'],[3,5,'3-5'],[6,12,'6-12'],[13,1e9,'13 ומעלה']];
  const unBreak=bk.map(([lo,hi,name])=>{
    const g=unassigned.filter(x=>x.len>=lo&&x.len<=hi);
    const lab=g.filter(x=>{const m=labStat[x.lab||''];return m&&m.n>=5&&m.top===x.now;});
    const labMix=g.filter(x=>mixed(x.lab)).length;
    const isP=n=>n&&!GENERIC.test(n);
    const both=g.filter(x=>isP(x.prevSp)&&isP(x.nextSp));
    const bothSame=both.filter(x=>x.prevSp===x.nextSp);
    return {name,n:g.length,labelTopRight:lab.length,labelMixed:labMix,bothNeighbours:both.length,sameNeighbour:bothSame.length,sameNeighbourRight:bothSame.filter(x=>x.prevSp===x.now).length,prevRight:g.filter(x=>isP(x.prevSp)&&x.prevSp===x.now).length};
  });
  const topBias=topPerson?{name:topPerson[0],n:topPerson[1],wrong:wrong.filter(x=>x.was===topPerson[0]).length}:null;
  const labels=Object.entries(labStat).filter(([l])=>l&&!GENERIC.test('')).map(([l,m])=>({label:l,n:m.n,top:m.top,share:Math.round(100*m.share),people:m.people})).sort((a,b)=>b.n-a.n).slice(0,8);
  return {unBreak,runSim,turnSim,fillStats,wrongList,assigned:assigned.length,wrong:wrong.length,unassigned:unassigned.length,causes,unassignedFixable:fixable,topBias,labels};
}

/* ייצוא הטעויות לקובץ לבדיקה חיצונית. full=false: הטקסט מקוצר ל-8 מילים ראשונות (תוכן של לקוחות).
   ctx = כמה פסקאות הקשר לפני ואחרי (מהנוסח הסופי). מחזיר {json, text} */
export function exportErrors(snap,paras,{full=false,ctx=2,name=''}={}){
  const d=diagnose(snap,paras);
  const ps=paras.filter(p=>p.speaker&&p.text&&String(p.text).trim());
  const cut=t=>{if(full)return String(t);const w=String(t).split(/\s+/).filter(Boolean);return w.slice(0,8).join(' ')+(w.length>8?' ...':'');};
  const items=d.wrongList.map((x,k)=>({
    n:k+1,cause:x.cause,causeLabel:CAUSES[x.cause].label,
    system:x.was,correct:x.now,decision:['לא ידוע','בטוחה','לא בטוחה (צהוב)','הושלמה לפי תווית'][x.cat||0],why:x.why||'',
    softwareLabel:x.lab||'',timeSec:x.t!=null&&x.t>=0?x.t:null,words:x.len,text:cut(x.text),
    before:ps.slice(Math.max(0,x.q-ctx),x.q).map(p=>({speaker:p.speaker,text:cut(p.text)})),
    after:ps.slice(x.q+1,x.q+1+ctx).map(p=>({speaker:p.speaker,text:cut(p.text)}))
  }));
  const json=JSON.stringify({work:name,exportedAt:new Date().toISOString(),fullText:!!full,
    summary:{assigned:d.assigned,wrong:d.wrong,unassigned:d.unassigned,causes:d.causes.map(c=>({cause:c.id,label:c.label,n:c.n,fix:c.fix})),labels:d.labels},items},null,1);
  return {json,count:items.length};
}

