import {SPK_RE,W,all,boldRPr,ltr,mkPara,mkRun,pPrOf,paraText,rPrOf,runsOf,textOf} from './templateDom.js';
// בניית התמליל באותו עיצוב של תמליל לדוגמה שבתבנית, כולל כותרות. הועבר מ-template.js בלי שינוי.
export function buildFromSample(dom,body,paras,sect,opts){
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
    if(p.blank)out.push(mkPara(dom,PC,[]));
    else if(p.speaker)out.push(mkPara(dom,P,[mkRun(dom,RS,p.speaker+':'),mkRun(dom,RT,'\t'),mkRun(dom,RX,p.text)]));
    else if(p.tag)out.push(mkPara(dom,PC,[mkRun(dom,boldRPr(dom,RX),p.text)]));   // תגית בשורה נפרדת, בלי דובר ובלי טאב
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
export async function headingInfo(zip,dom){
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
export const hName=(lvl,out)=>lvl===3?(out[2]&&out[2].marker?2:3):lvl;
export function mkHeading(dom,p,H){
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
export function dropSampleHeadings(dom,H,opts){
  // פסקאות הדוגמה {{סעיף}}/{{החלטה}} נשמרות בצד (העיצוב שלהן כבר נלקח) ויוצאות מהדף
  Object.values(H).forEach(x=>{if(x.marker&&x.sample&&x.sample.parentNode)x.sample.remove();});
  if(!opts.paras.some(p=>p.h))return;
  // כשהדף מסמן את הכותרות ב-{{סעיף}}/{{החלטה}}, שאר הפסקאות בסגנון הזה שייכות לדף ונשארות
  const ids=new Set(Object.values(H).filter(x=>!x.marker).map(x=>x.id));
  all(dom,'p').forEach(p=>{const ps=all(p,'pStyle')[0];if(ps&&ids.has(ps.getAttributeNS(W,'val'))&&textOf(p).trim()&&!/\{\{/.test(textOf(p)))p.remove();});
}
