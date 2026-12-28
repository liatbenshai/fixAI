// כלים לעבודה עם ה-XML של Word: חיפוש צמתים, טקסט של פסקה, ובניית ריצות ופסקאות. הועבר מ-template.js בלי שינוי.
export const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const SPK_RE=/^([^\t:]{1,60}):\t/;
export const ltr=v=>/[א-ת]/.test(v)?v:'‎'+v+'‎';

export const kidsOf=(n,name)=>[...n.childNodes].filter(c=>c.nodeType===1&&c.namespaceURI===W&&c.localName===name);
export const all=(n,name)=>[...n.getElementsByTagNameNS(W,name)];
export const textOf=n=>all(n,'t').map(t=>t.textContent).join('');
export function paraText(p){
  // הטקסט כולל טאבים, כדי לזהות "שם:<Tab>"
  let s='';
  const walk=n=>{for(const c of n.childNodes){if(c.nodeType!==1)continue;
    if(c.namespaceURI===W&&c.localName==='t')s+=c.textContent;
    else if(c.namespaceURI===W&&c.localName==='tab'&&c.parentNode.localName==='r')s+='\t';
    else if(!(c.namespaceURI===W&&(c.localName==='pPr'||c.localName==='rPr')))walk(c);}};
  walk(p);return s;
}

// הפסקה הקודמת או הבאה (אח באותה רמה)
export const sib=(p,d)=>{let n=d<0?p.previousSibling:p.nextSibling;while(n&&!(n.nodeType===1&&n.localName==='p'))n=d<0?n.previousSibling:n.nextSibling;return n;};
/* ---------- בניית פסקאות בעיצוב של התבנית ---------- */
export function mkRun(dom,rPr,content){
  const r=dom.createElementNS(W,'w:r');
  if(rPr)r.appendChild(rPr.cloneNode(true));
  if(content==='\t'){r.appendChild(dom.createElementNS(W,'w:tab'));}
  else{const t=dom.createElementNS(W,'w:t');t.setAttribute('xml:space','preserve');t.textContent=content;r.appendChild(t);}
  return r;
}
// עותק של עיצוב הריצה עם בולד (להערות בשורה נפרדת)
export function boldRPr(dom,rPr){
  const n=rPr?rPr.cloneNode(true):dom.createElementNS(W,'w:rPr');
  [...n.childNodes].forEach(c=>{if(c.nodeType===1&&(c.localName==='b'||c.localName==='bCs'))n.removeChild(c);});
  const b=dom.createElementNS(W,'w:b'),bc=dom.createElementNS(W,'w:bCs');
  let ref=n.firstChild;   // לפי סדר הסכמה: אחרי rStyle ו-rFonts
  while(ref&&ref.nodeType===1&&(ref.localName==='rStyle'||ref.localName==='rFonts'))ref=ref.nextSibling;
  n.insertBefore(b,ref);n.insertBefore(bc,ref);
  return n;
}
export function mkPara(dom,pPr,runs){
  const p=dom.createElementNS(W,'w:p');
  if(pPr)p.appendChild(pPr.cloneNode(true));
  runs.forEach(r=>p.appendChild(r));
  return p;
}
export const runsOf=p=>kidsOf(p,'r').concat(all(p,'r').filter(r=>r.parentNode!==p)).filter((r,i,a)=>a.indexOf(r)===i);
export const rPrOf=r=>r?kidsOf(r,'rPr')[0]||null:null;
export const pPrOf=p=>kidsOf(p,'pPr')[0]||null;
