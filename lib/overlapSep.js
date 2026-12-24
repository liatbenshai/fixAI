// הפרדת דיבור חופף בקטע קצר: החלקים הטהורים (בחירת קטע, פירוק פלט המודל, איזון עוצמה).
// ההרצה עצמה (לכידת הקטע, המודל) נמצאת ב-overlapRun.js ורצה בדפדפן בלבד.
export const SEP_RATE=16000;       // קצב הדגימה שהמודל מצפה לו
export const SEG_DEFAULT=15;       // שניות, כשלא סומן קטע
export const SEG_MAX=20;           // תקרה: מעבר לזה המודל איטי מדי בדפדפן
export const SEG_MIN=1;

// הקטע להפרדה: קטע A-B שסומן (אם הוא תקין), אחרת סביב המקום הנוכחי (מעט לפניו, רוב הקטע אחריו)
export function pickSegment({cur=0,dur=0,loop={}}){
  const {a,b}=loop||{};
  let s,e;
  if(a!=null&&b!=null&&b>a){s=a;e=b;}
  else{s=Math.max(0,cur-3);e=s+SEG_DEFAULT;}
  if(e-s>SEG_MAX)e=s+SEG_MAX;
  if(dur>0&&e>dur){e=dur;if(e-s<SEG_DEFAULT)s=Math.max(0,e-SEG_DEFAULT);}
  s=Math.max(0,s);
  return {start:+s.toFixed(2),end:+e.toFixed(2),ok:e-s>=SEG_MIN,capped:!!(a!=null&&b!=null&&b>a&&b-a>SEG_MAX)};
}

// פלט המודל יכול להגיע כ-[1,N,2] (מקורות אחרונים), כ-[2,1,N] / [1,2,N] (מקורות ראשונים) או כשני טנזורים נפרדים.
// מחזיר מערך של Float32Array, אחד לכל דובר, או null אם הצורה לא מוכרת.
export function unpackOutputs(outs,n){
  const list=Array.isArray(outs)?outs:[outs];
  if(list.length>=2&&list.every(o=>o&&o.data&&o.data.length===n))return list.map(o=>Float32Array.from(o.data));
  const o=list[0];if(!o||!o.data)return null;
  const d=o.dims||[],data=o.data;
  const k=Math.round(data.length/n);
  if(k<2||k*n!==data.length)return null;
  const srcLast=d.length>=2&&d[d.length-1]===k&&d[d.length-2]===n;
  const res=[];
  for(let j=0;j<k;j++){
    const x=new Float32Array(n);
    if(srcLast)for(let i=0;i<n;i++)x[i]=data[i*k+j];
    else for(let i=0;i<n;i++)x[i]=data[j*n+i];
    res.push(x);
  }
  return res;
}

export const rms=x=>{let s=0;for(let i=0;i<x.length;i++)s+=x[i]*x[i];return x.length?Math.sqrt(s/x.length):0;};
export const peak=x=>{let p=0;for(let i=0;i<x.length;i++){const v=Math.abs(x[i]);if(v>p)p=v;}return p;};

// המודל מחזיר דוברים בעוצמה שרירותית: מחזירים אותם לעוצמת המקור (חלקי מספר הדוברים), בלי חיתוך
export function levelTo(mix,srcs){
  const target=rms(mix);
  const outs=srcs.map(s=>{
    const r=rms(s);const g=r>1e-6?target/r/Math.sqrt(srcs.length):1;
    const o=new Float32Array(s.length);for(let i=0;i<s.length;i++)o[i]=s[i]*g;return o;
  });
  const p=Math.max(...outs.map(peak),1e-9);
  if(p>0.98){const f=0.98/p;outs.forEach(o=>{for(let i=0;i<o.length;i++)o[i]*=f;});}
  return outs;
}

// אנרגיה של כל דובר, כדי לסדר: "דובר א'" הוא החזק יותר בקטע
export function orderByEnergy(srcs){return srcs.map((s,i)=>({s,i,e:rms(s)})).sort((x,y)=>y.e-x.e).map(x=>x.s);}

// בדיקת שפיות: אם מקור אחד כמעט אילם, כנראה בקטע דיבר רק אדם אחד
export function lookSingle(srcs){
  const e=srcs.map(rms).sort((a,b)=>b-a);
  return e.length>=2&&e[0]>0&&e[1]/e[0]<0.12;
}
