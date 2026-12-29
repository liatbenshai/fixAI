/* מספרי עבודות בתוך תיקיית לקוח, ועבודה "ממתינה" (עוד אין תמלול AI).
   מספר העבודה נשמר ב-meta.jobNo. "תת תיקייה" = כל העבודות של אותו מספר. עבודה ממתינה = meta.pending, עד שמעלים לה תמלול. */
export const jobNoOf=w=>String((w&&w.meta&&w.meta.jobNo)||'').trim();
export const isPending=w=>!!(w&&w.meta&&w.meta.pending);

// עבודה ריקה שממתינה לתמלול. ההגדרות של הלקוח (דוברים, תבנית, תיקיית ייצוא) נלקחות מהתיקייה כשמעלים את התמלול
export function pendingWork(folder,{jobNo,name,due}){
  const no=String(jobNo||'').trim();
  const nm=String(name||'').trim()||(no?'עבודה '+no:'עבודה ממתינה');
  return {name:nm,raw:'',baseline:'',html:'<p><br></p>',speakers:[],
    meta:{folder:folder?folder.id:undefined,jobNo:no||undefined,pending:true,due:due||undefined,fOrder:folder&&folder.order?folder.order:undefined}};
}

// קיבוץ לפי מספר עבודה: ממתינות קודם, אחר כך לפי מספר (מספרים בסדר יורד, החדשה למעלה). בלי מספר בסוף
export function groupByJob(list){
  const m=new Map();
  list.forEach(w=>{const k=jobNoOf(w);if(!m.has(k))m.set(k,[]);m.get(k).push(w);});
  const num=k=>/^\d+$/.test(k)?+k:null;
  return [...m.entries()].map(([jobNo,works])=>({jobNo,works}))
    .sort((a,b)=>{
      if(!a.jobNo!==!b.jobNo)return a.jobNo?-1:1;
      const pa=a.works.some(isPending),pb=b.works.some(isPending);
      if(pa!==pb)return pa?-1:1;
      const na=num(a.jobNo),nb=num(b.jobNo);
      if(na!=null&&nb!=null)return nb-na;
      return b.jobNo.localeCompare(a.jobNo,'he');
    });
}
// חיפוש בתיקייה: מספר עבודה, שם או שם קובץ
export const matchJob=(w,q)=>{const s=String(q||'').trim();return !s||(jobNoOf(w)+' '+w.name+' '+((w.meta||{}).audioName||'')).includes(s);};
// מספרי העבודות שכבר קיימים בתיקייה (להשלמה אוטומטית)
export const jobNosOf=list=>[...new Set(list.map(jobNoOf).filter(Boolean))];
