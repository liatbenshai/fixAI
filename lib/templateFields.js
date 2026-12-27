import {W,all,ltr,sib,textOf} from './templateDom.js';
// עדכון ערכי כותרות ושדות {{...}} בתוך התבנית. הועבר מ-template.js בלי שינוי.
/* ---------- כותרות: עדכון הערך שאחרי תווית ---------- */
export function setLabelValue(doc,label,value,onlyEmpty=false){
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
    if(onlyEmpty&&vals.length)return;   // כבר יש ערך אחרי התווית: לא דורסים
    if(!vals.length){first.textContent=first.textContent.slice(0,cut)+' '+(value?ltr(value):'');first.setAttribute('xml:space','preserve');return;}
    vals.forEach((v,k)=>{v.n.textContent=v.keep+(k===0&&value?ltr(value):'');v.n.setAttribute('xml:space','preserve');});
  });
  return hit;
}

// "שעה:" או "שעת ההקלטה:" ריקים בדף קיים מתמלאים בשעת ההקלטה. אם כבר יש שם ערך, הוא נשאר
export function fillTimeLabels(doc,time){
  if(!time)return false;let hit=false;
  for(const l of ['שעת ההקלטה:','שעה:'])hit=setLabelValue(doc,l,time,true)||hit;
  return hit;
}
// בברירת מחדל של כמה שורות, // מפריד בין השורות
export const defText=d=>String(d||'').replace(/\s*\/\/\s*/g,'\n').trim();
/* ---------- שדות בתבנית: {{שם הקובץ}}, {{מספר הזמנה}} וכו' ----------
   Word מפצל לפעמים טקסט לכמה קטעים, ולכן מחברים את הפסקה, מחליפים, ושמים בקטע הראשון */
export function fillPlaceholders(doc,values){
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


/* "דוברים:" בדף של הלקוח הופך ל"דובר:" או "דוברת:" כשיש דובר אחד בהקלטה.
   Word מפצל לפעמים את המילה לכמה קטעים ("דובר" + "ים" + ":"), ולכן מחפשים בטקסט המחובר של הפסקה */
export function renameSpeakersLabel(doc,label){
  if(!label||label==='דוברים')return false;
  let hit=false;
  all(doc,'p').forEach(p=>{
    const ts=all(p,'t');const txt=ts.map(t=>t.textContent).join('');
    const re=/דוברים(?=[\s\u200e\u200f]*:)/g;let m;const spans=[];
    while((m=re.exec(txt)))spans.push([m.index,m.index+m[0].length]);
    if(!spans.length)return;
    // מהסוף להתחלה, כדי שהמקומות לא יזוזו
    spans.reverse().forEach(([a,b])=>{
      let pos=0,first=true;
      ts.forEach(t=>{
        const s0=pos,e0=pos+t.textContent.length;pos=e0;
        const x=Math.max(a,s0),y=Math.min(b,e0);
        if(x>=y)return;
        const c=t.textContent;
        t.textContent=c.slice(0,x-s0)+(first?label:'')+c.slice(y-s0);
        t.setAttribute('xml:space','preserve');first=false;hit=true;
      });
    });
  });
  return hit;
}
