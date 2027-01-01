// דף מקליט: קליטה מקובץ אקסל (התבנית דף-מקליט-תבנית.xlsx) והתאמה לפסקאות התמליל.
// בדף אין זמן לכל החלפת דובר, רק סימון בערך כל רבע שעה. ההתאמה נשענת על הסדר ועל המילים הראשונות.
import JSZip from 'jszip';

/* ---------- קריאת אקסל ---------- */
const xmlDoc=s=>new DOMParser().parseFromString(s,'application/xml');
const colIdx=ref=>{const m=/^([A-Z]+)/.exec(ref||'');let n=0;if(m)for(const ch of m[1])n=n*26+ch.charCodeAt(0)-64;return n-1;};
// שעה מאקסל: טקסט "17:05" או שבר של יום (0.7118)
function cellTime(v){
  if(v==null||v==='')return '';
  const s=String(v).trim();
  if(/^\d{1,2}[:.]\d{2}/.test(s))return s.replace('.',':').slice(0,5);
  const f=parseFloat(s);
  if(!isNaN(f)&&f>0&&f<1){const m=Math.round(f*1440);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
  return s;
}
async function readSheets(file){
  const zip=await JSZip.loadAsync(await file.arrayBuffer());
  const ss=[];const sst=zip.file('xl/sharedStrings.xml');
  if(sst){const d=xmlDoc(await sst.async('string'));
    for(const si of Array.from(d.getElementsByTagName('si')))ss.push(Array.from(si.getElementsByTagName('t')).map(t=>t.textContent).join(''));}
  const wb=xmlDoc(await zip.file('xl/workbook.xml').async('string'));
  const rels=xmlDoc(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const target={};for(const r of Array.from(rels.getElementsByTagName('Relationship')))target[r.getAttribute('Id')]=r.getAttribute('Target');
  const out={};
  for(const sh of Array.from(wb.getElementsByTagName('sheet'))){
    const rid=sh.getAttribute('r:id')||sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
    let t=target[rid]||'';t=t.replace(/^\/?xl\//,'').replace(/^\//,'');
    const f=zip.file('xl/'+t);if(!f)continue;
    const d=xmlDoc(await f.async('string'));
    const rows=[];
    for(const r of Array.from(d.getElementsByTagName('row'))){
      const row=[];
      for(const c of Array.from(r.getElementsByTagName('c'))){
        const type=c.getAttribute('t');const v=c.getElementsByTagName('v')[0];
        let val=v?v.textContent:'';
        if(type==='s')val=ss[+val]||'';
        else if(type==='inlineStr'){const is=c.getElementsByTagName('t');val=Array.from(is).map(x=>x.textContent).join('');}
        row[colIdx(c.getAttribute('r'))]=val;
      }
      rows.push(row);
    }
    out[sh.getAttribute('name')]=rows;
  }
  return out;
}
// מחזיר {start:'17:00', people:[{name,role,addr}], rows:[{time,name,words,note}]}
export async function readRecorderXlsx(file){
  const sh=await readSheets(file);
  const names=Object.keys(sh);
  const find=re=>names.find(n=>re.test(n));
  const det=sh[find(/פרטי/)]||[];
  const talk=sh[find(/מי דיבר|דוברים/)]||sh[names[names.length-1]]||[];
  let start='';const people=[];const agenda=[];
  let inPeople=false,inAgenda=false;
  det.forEach(r=>{
    const a=String(r[0]||'').trim(),b=String(r[1]||'').trim();
    // סדר יום: שורה שמתחילה ב"סדר יום" (הסעיפים בתא שלידה או בשורות שמתחתיה, עד שורה ריקה או כותרת הנוכחים)
    if(/^סדר( ה)?יום/.test(a)){inAgenda=true;inPeople=false;if(b)agenda.push(b);return;}
    if(inAgenda){if(!a&&!b){inAgenda=false;}else if(a==='שם מלא'||/שעת תחילת/.test(a)){inAgenda=false;}else{agenda.push(a||b);return;}}
    if(/שעת תחילת/.test(a))start=cellTime(r[1]);
    if(a==='שם מלא'){inPeople=true;return;}
    if(inPeople&&a)people.push({name:a,role:b,addr:String(r[2]||'').trim(),num:String(r[3]??'').trim()});
  });
  const rows=[];
  talk.forEach((r,i)=>{
    if(i===0&&/שם|שעה/.test(String(r[1]||'')+String(r[0]||'')))return;   // שורת הכותרת
    const name=String(r[1]||'').trim(),words=String(r[2]||'').trim();
    if(!name&&!words)return;
    // אפשר לרשום מספר במקום שם, לפי עמודת המספר ברשימת הנוכחים
    const byNum=/^\d+$/.test(name)?people.find(p=>p.num===name):null;
    rows.push({time:cellTime(r[0]),name:byNum?byNum.name:name,num:byNum?name:'',words,note:String(r[3]||'').trim()});
  });
  // שורות הדוגמה מהתבנית, אם שכחו למחוק אותן (רק התאמה מדויקת לדוגמה)
  const DEMO_P=['משה כהן|יו"ר','דנה לוי|מזכירת המועצה'];
  const DEMO_R=['משה כהן|אני פותח את הישיבה','דנה לוי|לפני שנתחיל רק עדכון','משה כהן|אני מעלה להצבעה','דנה לוי|הסעיף הבא הוא'];
  return {agenda:agenda.map(x=>x.replace(/^\d+[.)]\s*/,'')),start,people:people.filter(p=>!DEMO_P.includes(p.name+'|'+p.role)),rows:rows.filter(r=>!DEMO_R.includes(r.name+'|'+r.words))};
}

/* ---------- התאמה לפסקאות ---------- */
const FIN={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
export const normW=s=>String(s||'').replace(/[֑-ׇ]/g,'').replace(/[ךםןףץ]/g,c=>FIN[c]).replace(/[^א-תa-zA-Z0-9\s]/g,' ').split(/\s+/).filter(Boolean)
  .map(w=>w.length>3?w.replace(/^[והבלמש](?=[א-ת]{3})/,''):w);
// "11:30" בטיים קוד = 11 דקות ו-30 שניות; "1:05:20" = שעה, 5 דקות, 20 שניות
const recSec=s=>{const m=/^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s||'');if(!m)return null;return m[3]!=null?(+m[1])*3600+(+m[2])*60+(+m[3]):(+m[1])*60+(+m[2]);};
const toSec=hm=>{const m=/^(\d{1,2}):(\d{2})/.exec(hm||'');return m?(+m[1])*3600+(+m[2])*60:null;};
// כמה מהמילים שנרשמו מופיעות בתחילת הפסקה, ובאיזה מקום
function matchAt(wordsN,lineN){
  const n=Math.min(wordsN.length,6);if(!n)return null;
  const want=wordsN.slice(0,n);
  let best=null;
  const maxStart=Math.min(lineN.length-1,40);
  for(let s=0;s<=maxStart;s++){
    let hit=0,j=s;
    for(const w of want){
      let k=j;while(k<lineN.length&&k<j+3&&lineN[k]!==w&&!(w.length>=3&&lineN[k].startsWith(w.slice(0,3))&&Math.abs(lineN[k].length-w.length)<=2))k++;
      if(k<lineN.length&&k<j+3){hit++;j=k+1;}
    }
    const sc=hit/n;
    if(!best||sc>best.score+0.01||(Math.abs(sc-best.score)<=0.01&&s<best.at))best={score:sc,at:s};
    if(sc===1)break;
  }
  return best;
}
/* lines: [{speaker, content, t?}] כמו parseLines (רק שורות עם דובר). sheet: מ-readRecorderXlsx.
   מחזיר עוגנים: [{i, name, at, score, time}] - i = מקום הפסקה ברשימה, at>2 = הדובר מתחיל באמצע הפסקה */
export function alignSheet(lines,sheet){
  const lineN=lines.map(l=>normW(l.content));
  const startSec=toSec(sheet.start);
  const out=[];let pos=0;
  sheet.rows.forEach((r,ri)=>{
    const wn=normW(r.words);if(!wn.length||!r.name)return;
    /* שורה של מילה או שתיים ("עוד הערה", "תודה רבה") מתאימה כמעט לכל פסקה, ובבדיקה על עבודה אמיתית זה עיגן דובר לא נכון. לא עוגנים אותה */
    if(wn.length<3)return;
    // סימון זמן: מקרבים את החיפוש לאזור הזה בהקלטה (בטווח רחב, כי הסימון משוער)
    let lo=pos,hi=Math.min(lines.length,pos+80);
    // זמן בתוך ההקלטה (טיים קוד, דקות:שניות) או שעה בשעון פחות שעת ההתחלה
    const rec=sheet.timeKind==='recording'||(!sheet.start&&sheet.timeKind!=='clock');
    const ts=rec?recSec(r.time):toSec(r.time);
    if(ts!=null&&(rec||startSec!=null)&&lines.some(l=>l.t!=null)){
      let rel=rec?ts:ts-startSec;if(rel<0)rel+=86400;
      const near=lines.findIndex(l=>l.t!=null&&l.t>=rel-600);
      if(near>=0){lo=Math.max(pos,near);hi=Math.min(lines.length,Math.max(lo+80,lines.findIndex(l=>l.t!=null&&l.t>rel+600)));if(hi<=lo)hi=Math.min(lines.length,lo+80);}
    }
    let best=null;
    for(let i=lo;i<hi;i++){
      const m=matchAt(wn,lineN[i]);if(!m)continue;
      const need=wn.length>=3?0.6:1;
      if(m.score>=need&&(!best||m.score>best.score+0.15||(m.score>=best.score-0.15&&i<best.i&&m.at<=best.at))){best={i,...m};if(m.score===1&&m.at<=2)break;}
    }
    if(best&&best.at>2&&wn.length<4)best=null;   // התחלה באמצע פסקה דורשת לפחות 4 מילים תואמות
    if(best){out.push({i:best.i,row:ri,name:r.name,at:best.at,score:best.score,time:r.time,words:r.words});pos=best.i+(best.at>2?0:1);}
  });
  return out;
}

/* סדר הדוברים בדף בין שני עוגנים: שורות הדף שלא הותאמו לפסקה (קצרות או לא ברורות) עדיין אומרות מי דיבר ובאיזה סדר.
   מחזיר [{from,to,turns:[{name,words}]}] לכל זוג עוגנים עוקבים שיש ביניהם שורות בדף */
export function sheetStretches(anchors,sheet,max=40,n=0){
  const real=anchors.filter(x=>x.row!=null).sort((x,y)=>x.i-y.i);
  // גבולות וירטואליים: תחילת ההקלטה וסופה, כדי שגם שורות הדף לפני העוגן הראשון ואחרי האחרון ייכללו
  const a=[...(n?[{i:0,row:-1}]:[]),...real,...(n?[{i:n,row:sheet.rows.length}]:[])];
  const out=[];
  for(let k=0;k+1<a.length;k++){
    const r1=a[k].row,r2=a[k+1].row;
    if(r2-r1<2||a[k+1].i<=a[k].i)continue;
    const turns=sheet.rows.slice(r1+1,r2).filter(r=>r.name).slice(0,max).map(r=>{const w=String(r.words||'').split(/\s+/).filter(Boolean);return {name:r.name,words:w.length>=4?w.slice(0,6).join(' '):''};});   // מילים ראשונות רק כשהן ארוכות וחד-משמעיות; בשורה קצרה רק סדר הדוברים
    if(turns.length)out.push({from:a[k].i,to:a[k+1].i,turns,start:a[k].name||'',end:a[k+1].name||''});
  }
  return out;
}
