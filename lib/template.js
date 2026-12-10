'use client';
/* ייצוא על דף הלוגו של המשרד.
   הקובץ שהועלה בהגדרות (docx או dotx) משמש כתבנית: הלוגו, הכותרות, השוליים, הגופנים,
   מספור השורות ומספרי העמודים נשארים כמו שהם.

   שלושה מצבים, לפי מה שיש בגוף הקובץ:
   1. תמליל לדוגמה (פסקאות "שם:<Tab>טקסט"): המערכת לומדת ממנו את העיצוב של הכותרת,
      של שורות הפרטים, של שם הדובר ושל הטקסט, ובונה את התמליל החדש באותו עיצוב בדיוק.
      שורת "סוף ההקלטה" נשמרת בסוף.
   2. פסקה שכתוב בה {{תמליל}}: התמליל נכנס במקומה.
   3. אחרת: גוף הקובץ מוחלף בתמליל, חוץ מתמונות שמעוגנות בגוף.
   בכל המצבים, בכותרות העליונות והתחתונות מתעדכנים "שם הקובץ:" ו"מספר הזמנה:".
   ובכל מקום בקובץ אפשר לכתוב שדות כמו {{שם הקובץ}}, {{מספר הזמנה}}, {{תאריך ההקלטה}}, {{אורך ההקלטה}}, {{דוברים}},
   {{תאריך עברי}}, {{תאריך לועזי}}, וגם שדות משלך ({{סוג ישיבה}}), שממלאים בעבודה או בתיקייה (lib/fields.js). */
import {bodyXml,NS} from './docx.js';

const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const SPK_RE=/^([^\t:]{1,60}):\t/;
const ltr=v=>/[א-ת]/.test(v)?v:'‎'+v+'‎';

const kidsOf=(n,name)=>[...n.childNodes].filter(c=>c.nodeType===1&&c.namespaceURI===W&&c.localName===name);
const all=(n,name)=>[...n.getElementsByTagNameNS(W,name)];
const textOf=n=>all(n,'t').map(t=>t.textContent).join('');
function paraText(p){
  // הטקסט כולל טאבים, כדי לזהות "שם:<Tab>"
  let s='';
  const walk=n=>{for(const c of n.childNodes){if(c.nodeType!==1)continue;
    if(c.namespaceURI===W&&c.localName==='t')s+=c.textContent;
    else if(c.namespaceURI===W&&c.localName==='tab'&&c.parentNode.localName==='r')s+='\t';
    else if(!(c.namespaceURI===W&&(c.localName==='pPr'||c.localName==='rPr')))walk(c);}};
  walk(p);return s;
}

/* ---------- כותרות: עדכון הערך שאחרי תווית ---------- */
function setLabelValue(doc,label,value){
  let hit=false;
  all(doc,'p').forEach(p=>{
    // רצף של טקסטים וטאבים, לפי הסדר
    const seq=[];
    // שדות (עמוד X מתוך Y), תיבות תוכן וטאבים עוצרים את הערך, כדי לא למחוק טקסט שאחרי התווית
    const STOP=new Set(['tab','ptab','fldChar','fldSimple','instrText','br']);
    const walk=n=>{for(const c of n.childNodes){if(c.nodeType!==1)continue;
      if(c.namespaceURI===W&&c.localName==='t')seq.push(c);
      else if(c.namespaceURI===W&&STOP.has(c.localName)&&(c.localName!=='tab'||c.parentNode.localName==='r')){seq.push(c);if(c.localName!=='fldSimple')walk(c);}
      else if(c.namespaceURI===W&&c.localName==='sdt'){seq.push(c);walk(c);}
      else if(!(c.namespaceURI===W&&(c.localName==='pPr'||c.localName==='rPr'||c.localName==='sdtPr')))walk(c);}};
    walk(p);
    let txt='',pos=[];
    seq.forEach(n=>{pos.push(txt.length);txt+=n.localName==='t'?n.textContent:'\t';});
    const at=txt.indexOf(label);if(at<0)return;
    hit=true;
    const end=at+label.length;
    let i=pos.findIndex((s,k)=>s+(seq[k].localName==='t'?seq[k].textContent.length:1)>=end);
    // הטקסט שאחרי התווית באותו צומת
    const first=seq[i];
    const cut=end-pos[i];
    const tail=first.textContent.slice(cut);
    const vals=[];
    if(tail.replace(/[\s‎‏]/g,''))vals.push({n:first,keep:first.textContent.slice(0,cut)+' '});
    for(let k=i+1;k<seq.length&&seq[k].localName==='t';k++)if(seq[k].textContent.replace(/[\s‎‏]/g,''))vals.push({n:seq[k],keep:''});
    if(!vals.length){first.textContent=first.textContent.slice(0,cut)+' '+(value?ltr(value):'');first.setAttribute('xml:space','preserve');return;}
    vals.forEach((v,k)=>{v.n.textContent=v.keep+(k===0&&value?ltr(value):'');v.n.setAttribute('xml:space','preserve');});
  });
  return hit;
}

// הפסקה הקודמת או הבאה (אח באותה רמה)
const sib=(p,d)=>{let n=d<0?p.previousSibling:p.nextSibling;while(n&&!(n.nodeType===1&&n.localName==='p'))n=d<0?n.previousSibling:n.nextSibling;return n;};
// בברירת מחדל של כמה שורות, // מפריד בין השורות
export const defText=d=>String(d||'').replace(/\s*\/\/\s*/g,'\n').trim();
/* ---------- שדות בתבנית: {{שם הקובץ}}, {{מספר הזמנה}} וכו' ----------
   Word מפצל לפעמים טקסט לכמה קטעים, ולכן מחברים את הפסקה, מחליפים, ושמים בקטע הראשון */
function fillPlaceholders(doc,values){
  let hit=false;
  const PH=/\{\{\s*([^}]+?)\s*\}\}/g;
  // שדה עם ברירת מחדל מהדף: {{מקום|בית הידידות}}. אם לא מילאת ערך, נכנס מה שאחרי הקו
  values={...values};
  const txtAll=all(doc,'t').map(t=>t.textContent).join('');
  for(const m of txtAll.matchAll(PH)){
    const k=m[1],i=k.indexOf('|');if(i<0||(k in values&&String(values[k]||'').trim()))continue;
    const n=k.slice(0,i).trim(),d=k.slice(i+1).trim(),v=values[n];
    values[k]=(v!=null&&String(v).trim()!=='')?v:defText(d);
  }
  all(doc,'p').forEach(p=>{
    const ts0=all(p,'t');const txt0=ts0.map(t=>t.textContent).join('');
    if(!/\{\{[^}]+\}\}/.test(txt0)||/\{\{\s*תמליל\s*\}\}/.test(txt0))return;
    // פסקה שכולה שדה ריק (למשל תבליט של "חסרים" כשאין חסרים) יורדת, כדי שלא יישאר תבליט ריק
    const only=[...txt0.matchAll(PH)].map(m=>m[1]);
    if(!txt0.replace(PH,'').trim()&&only.every(k=>k in values&&!String(values[k]||'').trim())){
      // והכותרת שלפני הרשימה ("חסרים:") יורדת איתה, אם אין אחריה עוד שורה של הרשימה
      const prev=sib(p,-1),next=sib(p,1);p.remove();hit=true;
      const isLabel=q=>q&&/^[^:{}]{1,30}:$/.test(textOf(q).replace(/[\s\u200e\u200f]+/g,' ').trim());
      if(isLabel(prev)&&(!next||isLabel(next)||!textOf(next).trim()))
        prev.remove();
      return;}
    // "עדים:<Tab>{{עדים}}" כשאין עדים: כל השורה יורדת
    const rest=txt0.replace(PH,'').replace(/[\s\u200e\u200f]+/g,' ').trim();
    if(only.length&&/^[^:{}]{1,30}:$/.test(rest)&&only.every(k=>k in values&&!String(values[k]||'').trim())){p.remove();hit=true;return;}
    // ערך של כמה שורות: הפסקה משוכפלת, שורה לכל שורה. בשורות הנוספות התווית ("נוכחים:") יורדת והטאבים נשארים
    const multi=[...txt0.matchAll(PH)].map(m=>m[1]).find(k=>k in values&&/\n/.test(String(values[k]||'').trim()));
    if(multi){
      const lines=String(values[multi]).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      let after=p;
      lines.slice(1).forEach(line=>{
        const c=p.cloneNode(true);
        const ts=all(c,'t');const at=ts.findIndex(t=>t.textContent.includes('{{'));
        ts.forEach((t,i)=>{if(i<at)t.textContent='';});
        if(at>=0)ts[at].textContent=ts[at].textContent.replace(/^[^{]*/,'');
        fillOne(c,{...values,[multi]:line});
        after.parentNode.insertBefore(c,after.nextSibling);after=c;
      });
      fillOne(p,{...values,[multi]:lines[0]||''});hit=true;return;
    }
    if(fillOne(p,values))hit=true;
  });
  function fillOne(p,values){
    let ch=false;
    const ts=all(p,'t');
    // קודם בתוך כל קטע לחוד, כדי לשמור על טאבים ועיצוב
    ts.forEach(t=>{const o=t.textContent.replace(PH,(m,k)=>k in values?(values[k]?ltr(String(values[k])):''):m);
      if(o!==t.textContent){t.textContent=o;t.setAttribute('xml:space','preserve');ch=true;}});
    const txt=ts.map(t=>t.textContent).join('');
    const out=txt.replace(PH,(m,k)=>k in values?(values[k]?ltr(String(values[k])):''):m);
    if(out!==txt){ch=true;ts.forEach((t,i)=>{t.textContent=i===0?out:'';t.setAttribute('xml:space','preserve');});}
    return ch;
  }
  return hit;
}
export const PLACEHOLDERS=['כותרת','שם הקובץ','מספר הזמנה','תאריך ההקלטה','אורך ההקלטה','דוברים','שם העבודה','תאריך היום'];

/* ---------- בניית פסקאות בעיצוב של התבנית ---------- */
function mkRun(dom,rPr,content){
  const r=dom.createElementNS(W,'w:r');
  if(rPr)r.appendChild(rPr.cloneNode(true));
  if(content==='\t'){r.appendChild(dom.createElementNS(W,'w:tab'));}
  else{const t=dom.createElementNS(W,'w:t');t.setAttribute('xml:space','preserve');t.textContent=content;r.appendChild(t);}
  return r;
}
function mkPara(dom,pPr,runs){
  const p=dom.createElementNS(W,'w:p');
  if(pPr)p.appendChild(pPr.cloneNode(true));
  runs.forEach(r=>p.appendChild(r));
  return p;
}
const runsOf=p=>kidsOf(p,'r').concat(all(p,'r').filter(r=>r.parentNode!==p)).filter((r,i,a)=>a.indexOf(r)===i);
const rPrOf=r=>r?kidsOf(r,'rPr')[0]||null:null;
const pPrOf=p=>kidsOf(p,'pPr')[0]||null;

function buildFromSample(dom,body,paras,sect,opts){
  const isSpk=p=>SPK_RE.test(paraText(p));
  const isCont=p=>/^\t/.test(paraText(p));
  const firstIdx=paras.findIndex(isSpk);
  const sp=paras[firstIdx];
  const rs=runsOf(sp);
  const spkRun=rs.find(r=>all(r,'t').length&&textOf(r).trim());
  const tabRun=rs.find(r=>all(r,'tab').length);
  const textRun=[...rs].reverse().find(r=>all(r,'t').length&&textOf(r).trim());
  const P=pPrOf(sp),RS=rPrOf(spkRun),RT=rPrOf(tabRun)||RS,RX=rPrOf(textRun);
  // פסקת המשך (טאב ואז טקסט), אם יש בדוגמה
  const cont=paras.find(isCont);const PC=cont?pPrOf(cont):P;

  // הכותרת ושורות הפרטים
  const head=paras.slice(0,firstIdx);
  const nonEmpty=head.filter(p=>paraText(p).trim());
  const titleP=nonEmpty[0]||null;
  const metaP=nonEmpty[1]||titleP;
  const MP=metaP?pPrOf(metaP):null;
  const MR=metaP?rPrOf(runsOf(metaP).find(r=>all(r,'t').length)):null;
  const gap=head.length&&!paraText(head[head.length-1]).trim()?head[head.length-1]:null;
  const lenSuffix=/אורך ההקלטה[^\n]*דקות/.test(head.map(paraText).join('\n'))?' דקות':'';

  // סוף ההקלטה
  const endIdx=paras.findIndex((p,i)=>i>firstIdx&&/סוף ההקלטה/.test(paraText(p)));
  const endP=endIdx>=0?paras[endIdx]:null;
  const endGap=endIdx>0&&!paraText(paras[endIdx-1]).trim()?paras[endIdx-1]:null;

  const out=[];
  if(titleP){
    const tp=titleP.cloneNode(true);
    // כותרת שנבחרה לעבודה (הודעת וואטסאפ, סרטון...) במקום הכותרת של הדף, באותו עיצוב
    if(opts.customTitle){const ts=all(tp,'t');if(ts.length){ts[0].textContent=opts.title;ts.slice(1).forEach(t=>{t.textContent='';});}}
    out.push(tp);
  }
  const meta=line=>out.push(mkPara(dom,MP,[mkRun(dom,MR,line)]));
  const m=Object.fromEntries(opts.meta);
  if(m['שם הקובץ']){meta('שם הקובץ:');meta(ltr(m['שם הקובץ']));}
  if(m['דוברים']){meta((opts.spLabel||'דוברים')+':');meta(m['דוברים']);}
  if(m['תאריך ההקלטה'])meta('תאריך ההקלטה: '+ltr(m['תאריך ההקלטה']));
  if(m['אורך ההקלטה'])meta('אורך '+(opts.subject||'ההקלטה')+': '+ltr(m['אורך ההקלטה'])+lenSuffix);
  // תוויות מותאמות שהיו בראש הדוגמה (למשל "מספר ישיבה:"), עם הערך של העבודה
  const headTxt=head.map(paraText).join('\n');
  Object.entries(opts.labels||{}).forEach(([k,v])=>{if(v&&headTxt.includes(k+':'))meta(k+': '+ltr(v));});
  if(gap)out.push(gap.cloneNode(true));

  opts.paras.forEach(p=>{
    if(p.speaker)out.push(mkPara(dom,P,[mkRun(dom,RS,p.speaker+':'),mkRun(dom,RT,'\t'),mkRun(dom,RX,p.text)]));
    else if(p.tag)out.push(mkPara(dom,PC,[mkRun(dom,RX,p.text)]));   // תגית בשורה נפרדת, בלי דובר ובלי טאב
    else if(p.h)out.push(mkHeading(dom,p,opts._H));
    else out.push(mkPara(dom,PC,[mkRun(dom,RT,'\t'),mkRun(dom,RX,p.text)]));
  });
  if(endP){
    if(endGap)out.push(endGap.cloneNode(true));
    const ep=endP.cloneNode(true);
    // "-סוף ההודעה-" / "-סוף הסרטון-" לפי הכותרת
    if(opts.subject&&opts.subject!=='ההקלטה'){
      const ts=all(ep,'t');const one=ts.find(t=>t.textContent.includes('ההקלטה'));
      if(one)one.textContent=one.textContent.replace('ההקלטה',opts.subject);
      else if(ts.length){const full=ts.map(t=>t.textContent).join('').replace('ההקלטה',opts.subject);ts[0].textContent=full;ts.slice(1).forEach(t=>{t.textContent='';});}
    }
    out.push(ep);
  }

  paras.forEach(p=>p.remove());
  [...body.childNodes].forEach(n=>{if(n!==sect&&n.nodeType===1&&!(/drawing|pict/.test(new XMLSerializer().serializeToString(n))&&!textOf(n).trim()))n.remove();});
  out.forEach(n=>sect?body.insertBefore(n,sect):body.appendChild(n));
}

/* כותרות (סעיף = כותרת 1, החלטה = כותרת 2) בסגנונות הכותרת של הדף */
async function headingInfo(zip,dom){
  const out={};
  const f=zip.file('word/styles.xml');if(!f)return out;
  const st=await f.async('string');
  // פסקה עם {{סעיף}} או {{החלטה}} בדף קובעת את העיצוב של הכותרת
  const MARK={1:/\{\{\s*סעיף\s*\}\}/,2:/\{\{\s*החלטה\s*\}\}/,3:/\{\{\s*(?:תת[\s-]*סעיף|סעיף משנה)\s*\}\}/};
  for(const lvl of [1,2,3]){
    const mp=all(dom,'p').find(p=>MARK[lvl].test(textOf(p)));
    if(mp){
      const ps=all(mp,'pStyle')[0];const id=ps?ps.getAttributeNS(W,'val'):null;
      const blk=id?[...st.matchAll(/<w:style\b[^>]*w:type="paragraph"[^>]*>[\s\S]*?<\/w:style>/g)].map(x=>x[0]).find(b=>b.includes('w:styleId="'+id+'"')):null;
      out[lvl]={id,numbered:!!(blk&&/<w:numPr>/.test(blk))||!!all(mp,'numPr').length,sample:mp,marker:true};
      continue;
    }
    const m=[...st.matchAll(/<w:style\b[^>]*w:type="paragraph"[^>]*>[\s\S]*?<\/w:style>/g)].map(x=>x[0])
      .find(b=>new RegExp('<w:name w:val="heading '+hName(lvl,out)+'"','i').test(b));
    if(!m)continue;
    const id=(m.match(/w:styleId="([^"]+)"/)||[])[1];
    // פסקה לדוגמה בדף עם הסגנון הזה: ממנה לוקחים את העיצוב המדויק
    const sample=all(dom,'p').find(p=>{const ps=all(p,'pStyle')[0];return ps&&ps.getAttributeNS(W,'val')===id;});
    out[lvl]={id,numbered:/<w:numPr>/.test(m)||!!(sample&&all(sample,'numPr').length),sample};
  }
  return out;
}
// תת סעיף (3) לוקח את "כותרת 2" של הדף כשההחלטה מסומנת ב-{{החלטה}} (כמו בקריית ביאליק, "סעיף משנה"), אחרת "כותרת 3"
const hName=(lvl,out)=>lvl===3?(out[2]&&out[2].marker?2:3):lvl;
function mkHeading(dom,p,H){
  const info=H&&H[p.h];
  let text=p.text;
  if(p.h===1&&info&&info.numbered)text=text.replace(/^\s*\d+\s*[.)]\s*/,'');   // Word ממספר לבד
  if(p.h===3&&info&&info.numbered)text=text.replace(/^\s*\d+(?:\.\d+)*\.?\s+/,'');
  if(info&&info.sample){
    const r0=runsOf(info.sample).find(r=>all(r,'t').length&&textOf(r).trim());
    return mkPara(dom,pPrOf(info.sample),[mkRun(dom,rPrOf(r0),text)]);
  }
  const pPr=dom.createElementNS(W,'w:pPr');
  if(info){const ps=dom.createElementNS(W,'w:pStyle');ps.setAttributeNS(W,'w:val',info.id);pPr.appendChild(ps);}
  pPr.appendChild(dom.createElementNS(W,'w:bidi'));
  const rPr=dom.createElementNS(W,'w:rPr');
  if(!info){rPr.appendChild(dom.createElementNS(W,'w:b'));rPr.appendChild(dom.createElementNS(W,'w:bCs'));
    const ol=dom.createElementNS(W,'w:outlineLvl');ol.setAttributeNS(W,'w:val',String(p.h===3?1:p.h-1));pPr.appendChild(ol);}
  rPr.appendChild(dom.createElementNS(W,'w:rtl'));
  return mkPara(dom,pPr,[mkRun(dom,rPr,text)]);
}
// אם בתמליל יש כותרות, הכותרות לדוגמה שבדף ("נושא לדיון", "החלטה...") יורדות
function dropSampleHeadings(dom,H,opts){
  // פסקאות הדוגמה {{סעיף}}/{{החלטה}} נשמרות בצד (העיצוב שלהן כבר נלקח) ויוצאות מהדף
  Object.values(H).forEach(x=>{if(x.marker&&x.sample&&x.sample.parentNode)x.sample.remove();});
  if(!opts.paras.some(p=>p.h))return;
  // כשהדף מסמן את הכותרות ב-{{סעיף}}/{{החלטה}}, שאר הפסקאות בסגנון הזה שייכות לדף ונשארות
  const ids=new Set(Object.values(H).filter(x=>!x.marker).map(x=>x.id));
  all(dom,'p').forEach(p=>{const ps=all(p,'pStyle')[0];if(ps&&ids.has(ps.getAttributeNS(W,'val'))&&textOf(p).trim()&&!/\{\{/.test(textOf(p)))p.remove();});
}

/* מקום התמליל בדף:
   "דובר:<Tab>{{תמליל}}" או "דובר: {{תמליל}}" (באותה שורה, עם הרווח או הטאב שבדף),
   או שתי שורות: "דובר:" ואחריה פסקה עם {{תמליל}} בלבד (שם הדובר בשורה משלו).
   {{שם מלא}} במקום שם הדובר: בתמליל יופיע השם המלא והתפקיד */
const BIDI=/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const MARK_RE=/(?:\{\{|\}\})\s*תמליל\s*(?:\}\}|\{\{)/;
const isMarkP=p=>MARK_RE.test(textOf(p).replace(BIDI,''));  // }}תמליל{{ = {{תמליל}} שהוקלד מימין לשמאל
const FULL_RE=/\{\{\s*שם מלא\s*\}\}/;
function markerMode(paras,mark){
  const t=paraText(mark);
  const i=t.search(/\{\{\s*תמליל/);
  const pre=t.slice(0,i);
  const m=pre.match(/^([^\t]{1,60}):([ \t]+)$/);
  if(m)return {kind:'inline',sep:/\t/.test(m[2])?'\t':' ',full:FULL_RE.test(m[1])};
  if(!pre.trim()){
    const k=paras.indexOf(mark);
    let j=k-1;while(j>=0&&!paraText(paras[j]).trim())j--;
    const pt=j>=0?paraText(paras[j]).trim():'';
    if(j>=0&&j>=k-2&&/^[^\t]{1,60}:$/.test(pt))return {kind:'two',spP:paras[j],full:FULL_RE.test(pt)};
  }
  return null;
}
function buildAtMarker(dom,mark,opts,mode){
  mode=mode||{kind:'inline',sep:'\t'};
  const rs=runsOf(mark);
  const hasT=r=>all(r,'t').length&&textOf(r).trim();
  const textRun=rs.find(r=>/תמליל/.test(textOf(r)))||rs.find(r=>/\{\{/.test(textOf(r)))||[...rs].reverse().find(r=>all(r,'t').length);
  const spkRun=mode.kind==='two'?runsOf(mode.spP).find(hasT):rs.find(r=>hasT(r)&&r!==textRun&&!/תמליל/.test(textOf(r)));
  const tabRun=rs.find(r=>all(r,'tab').length);
  const P=pPrOf(mark),RS=rPrOf(spkRun),RX=rPrOf(textRun)||RS,RT=rPrOf(tabRun)||RS;
  const SP=mode.kind==='two'?pPrOf(mode.spP):P;
  const fo=opts.fullOf||{};
  const label=n=>(mode.full&&fo[n]?fo[n]:n)+':';
  const ins=n=>mark.parentNode.insertBefore(n,mark);
  opts.paras.forEach(p=>{
    if(p.h){ins(mkHeading(dom,p,opts._H));return;}
    if(p.tag){ins(mkPara(dom,P,[mkRun(dom,RX,p.text)]));return;}
    if(mode.kind==='two'){
      if(p.speaker)ins(mkPara(dom,SP,[mkRun(dom,RS,label(p.speaker))]));
      ins(mkPara(dom,P,[mkRun(dom,RX,p.text)]));return;
    }
    if(p.speaker)ins(mkPara(dom,P,mode.sep==='\t'?[mkRun(dom,RS,label(p.speaker)),mkRun(dom,RT,'\t'),mkRun(dom,RX,p.text)]
      :[mkRun(dom,RS,label(p.speaker)),mkRun(dom,RX,' '+p.text)]));
    else ins(mkPara(dom,P,mode.sep==='\t'?[mkRun(dom,RT,'\t'),mkRun(dom,RX,p.text)]:[mkRun(dom,RX,p.text)]));
  });
  if(mode.kind==='two')mode.spP.remove();
  mark.remove();
}

/* רשימת דוברים: פסקה (או כמה) עם {{שם דובר}} משוכפלת, שורה לכל דובר */
const SPK_FIELD=/\{\{\s*(שם דובר|שם הדובר|דובר)\s*\}\}/;
function fillSpeakerList(dom,speakers){
  const ps=all(dom,'p').filter(p=>SPK_FIELD.test(textOf(p)));
  if(!ps.length)return;
  const first=ps[0];
  (speakers.length?speakers:['']).forEach(name=>{
    const c=first.cloneNode(true);
    const ts=all(c,'t');const txt=ts.map(t=>t.textContent).join('').replace(new RegExp(SPK_FIELD.source,'g'),name);
    ts.forEach((t,i)=>{t.textContent=i===0?txt:'';t.setAttribute('xml:space','preserve');});
    first.parentNode.insertBefore(c,first);
  });
  ps.forEach(p=>p.remove());
}

/* Word מקפיד על סדר האלמנטים בקובץ ההגדרות, ולכן מכניסים כל הגדרה לפני האלמנט הראשון שאמור לבוא אחריה */
const SET_BEFORE_HIDE=['activeWritingStyle','proofState','formsDesign','attachedTemplate','linkStyles','stylePaneFormatFilter','stylePaneSortMethod','documentType','mailMerge','revisionView','trackRevisions','doNotTrackMoves','doNotTrackFormatting','documentProtection','autoFormatOverride','styleLockTheme','styleLockQFSet','defaultTabStop','autoHyphenation','consecutiveHyphenLimit','hyphenationZone','doNotHyphenateCaps','showEnvelope','summaryLength','clickAndTypeStyle','defaultTableStyle','evenAndOddHeaders','bookFoldRevPrinting','bookFoldPrinting','bookFoldPrintingSheets','drawingGridHorizontalSpacing','drawingGridVerticalSpacing','displayHorizontalDrawingGridEvery','displayVerticalDrawingGridEvery','doNotUseMarginsForDrawingGridOrigin','drawingGridHorizontalOrigin','drawingGridVerticalOrigin','doNotShadeFormData','noPunctuationKerning','characterSpacingControl','printTwoOnOne','strictFirstAndLastChars','noLineBreaksAfter','noLineBreaksBefore','savePreviewPicture','doNotValidateAgainstSchema','saveInvalidXml','ignoreMixedContent','alwaysShowPlaceholderText','doNotDemarcateInvalidXml','saveXmlDataOnly','useXSLTWhenSaving','saveThroughXslt','showXMLTags','alwaysMergeEmptyNamespace','updateFields','hdrShapeDefaults','footnotePr','endnotePr','compat','docVars','rsids','mathPr','attachedSchema','themeFontLang','clrSchemeMapping','doNotIncludeSubdocsInStats','doNotAutoCompressPictures','forceUpgrade','captions','readModeInkLockDown','smartTagType','schemaLibrary','shapeDefaults','doNotEmbedSmartTags','decimalSymbol','listSeparator'];
const SET_BEFORE_UPD=SET_BEFORE_HIDE.slice(SET_BEFORE_HIDE.indexOf('hdrShapeDefaults'));
function addSetting(sd,name,val,before){
  const root=sd.documentElement;
  if([...root.childNodes].some(n=>n.nodeType===1&&n.localName===name))return false;
  const el=sd.createElementNS(W,'w:'+name);if(val!=null)el.setAttributeNS(W,'w:val',val);
  const ref=[...root.childNodes].find(n=>n.nodeType===1&&before.includes(n.localName));
  root.insertBefore(el,ref||null);
  return true;
}

export async function buildDocxFromTemplate(b64,opts){
  const {default:JSZip}=await import('jszip');
  const zip=await JSZip.loadAsync(b64,{base64:true});
  const xml=await zip.file('word/document.xml').async('string');
  const dom=new DOMParser().parseFromString(xml,'application/xml');
  const body=dom.getElementsByTagNameNS(W,'body')[0];
  const kids=[...body.childNodes].filter(n=>n.nodeType===1);
  const sect=kids.find(n=>n.localName==='sectPr'&&n.namespaceURI===W);
  const paras=kids.filter(n=>n.localName==='p'&&n.namespaceURI===W);

  const mark=paras.find(n=>/\{\{\s*תמליל\s*\}\}/.test(textOf(n)));
  opts={...opts,_H:await headingInfo(zip,dom)};
  dropSampleHeadings(dom,opts._H,opts);
  const mode=mark?markerMode(paras,mark):null;
  if(mode){
    // "דובר:<Tab>{{תמליל}}" (או שורת דובר נפרדת): התמליל נכנס בדיוק שם, בעיצוב של השורות האלה. כל שאר הדף נשאר
    buildAtMarker(dom,mark,opts,mode);
  }else if(!mark&&paras.some(p=>SPK_RE.test(paraText(p)))){
    buildFromSample(dom,body,paras,sect,opts);
  }else{
    const frag=new DOMParser().parseFromString('<w:document '+NS+'><w:body>'+bodyXml(opts)+'</w:body></w:document>','application/xml');
    const ours=[...frag.getElementsByTagNameNS(W,'body')[0].childNodes].map(n=>dom.importNode(n,true));
    Object.entries(opts.labels||{}).forEach(([k,v])=>{if(v)setLabelValue(dom,k+':',v);});
    const marker=mark;
    if(marker){ours.forEach(n=>body.insertBefore(n,marker));marker.remove();}
    else{
      kids.forEach(n=>{if(n!==sect&&!(/drawing|pict/.test(new XMLSerializer().serializeToString(n))&&!textOf(n).trim()))n.remove();});
      ours.forEach(n=>sect?body.insertBefore(n,sect):body.appendChild(n));
    }
  }
  // רשת ביטחון: שורה עם {{תמליל}} שנשארה מהדף (בתוך טבלה או תיבה, או עם סוגריים הפוכים מהקלדה מימין לשמאל,
  // למשל "אורי אור: {{תמליל}}") לא יוצאת בקובץ
  all(body,'p').filter(isMarkP).forEach(p=>{
    // תא בטבלה חייב להשאיר פסקה אחת: שם רק מרוקנים אותה
    if(p.parentNode.localName==='tc'&&all(p.parentNode,'p').length===1)all(p,'r').forEach(r=>r.remove());else p.remove();
  });
  const m0=Object.fromEntries(opts.meta);
  const values={...m0,'כותרת':opts.title||'','מספר הזמנה':opts.order||'','שם העבודה':opts.workName||m0['שם הקובץ']||'','תאריך':m0['תאריך ההקלטה']||'',
    'תאריך היום':new Date().toLocaleDateString('he-IL').replace(/\//g,'.'),...(opts.extra||{})};
  fillSpeakerList(dom,opts.speakers||[]);
  fillPlaceholders(dom,values);
  const ser=d=>{let s=new XMLSerializer().serializeToString(d);if(!s.startsWith('<?xml'))s='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+s;return s;};
  zip.file('word/document.xml',ser(dom));

  // כותרות עליונות ותחתונות: שם הקובץ ומספר ההזמנה של העבודה הזו
  const m=Object.fromEntries(opts.meta);
  for(const name of Object.keys(zip.files).filter(n=>/^word\/(header|footer)\d*\.xml$/.test(n))){
    const hx=new DOMParser().parseFromString(await zip.file(name).async('string'),'application/xml');
    let changed=fillPlaceholders(hx,values);
    changed=setLabelValue(hx,'שם הקובץ:',m['שם הקובץ']||'')||changed;
    changed=setLabelValue(hx,'מספר הזמנה:',opts.order||'')||changed;
    Object.entries(opts.labels||{}).forEach(([k,v])=>{if(v)changed=setLabelValue(hx,k+':',v)||changed;});
    if(changed)zip.file(name,ser(hx));
  }
  // הגדרות המסמך: בלי סימוני הדקדוק והסגנון של Word, ועדכון תוכן העניינים כשהקובץ נפתח
  const stf=zip.file('word/settings.xml');
  if(stf){
    const sd=new DOMParser().parseFromString(await stf.async('string'),'application/xml');
    let ch=addSetting(sd,'hideGrammaticalErrors',null,SET_BEFORE_HIDE);
    if(/instrText[^>]*>\s*TOC\b/.test(xml))ch=addSetting(sd,'updateFields','true',SET_BEFORE_UPD)||ch;
    if(ch)zip.file('word/settings.xml',ser(sd));
  }
  // תבנית dotx הופכת למסמך רגיל
  const ctf=zip.file('[Content_Types].xml');
  if(ctf){
    const ct=(await ctf.async('string')).replace('application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml');
    zip.file('[Content_Types].xml',ct);
  }
  return await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
