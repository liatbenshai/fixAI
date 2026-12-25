// הפרדת דיבור חופף בקטע קצר: החלקים הטהורים (בחירת קטע, פירוק פלט המודל, איזון עוצמה).
// ההרצה עצמה (לכידת הקטע, המודל) נמצאת ב-overlapRun.js ורצה בדפדפן בלבד.
export const SEP_RATE=16000;       // קצב הדגימה שהמודל מצפה לו
export const SEG_DEFAULT=8;       // שניות, כשלא סומן קטע
export const SEG_MAX=12;           // תקרה: מעבר לזה איטי מדי בדפדפן
export const SEG_MIN=1;
export const SEG_MAX_REMOTE=25;  // בשרת עם כרטיס גרפי אפשר קטע ארוך יותר (התשובה חייבת להישאר מתחת ל-4.5MB)

// הקטע להפרדה: קטע A-B שסומן (אם הוא תקין), אחרת סביב המקום הנוכחי (מעט לפניו, רוב הקטע אחריו)
export function pickSegment({cur=0,dur=0,loop={},max=SEG_MAX}){
  const {a,b}=loop||{};
  let s,e;
  if(a!=null&&b!=null&&b>a){s=a;e=b;}
  else{s=Math.max(0,cur-3);e=s+SEG_DEFAULT;}
  if(e-s>max)e=s+max;
  if(dur>0&&e>dur){e=dur;if(e-s<SEG_DEFAULT)s=Math.max(0,e-SEG_DEFAULT);}
  s=Math.max(0,s);
  return {start:+s.toFixed(2),end:+e.toFixed(2),ok:e-s>=SEG_MIN,capped:!!(a!=null&&b!=null&&b>a&&b-a>max)};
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

// עיבוד בחלונות קצרים: חוסך זיכרון (במחשב חלש או בטלפון, חלון ארוך מדי מקריס את הדפדפן)
export const WIN=5*SEP_RATE,OVL=SEP_RATE; // חלון 5 שניות, חפיפה של שנייה
export function planChunks(n,win=WIN,ovl=OVL){
  if(n<=win)return [[0,n]];
  const hop=win-ovl,out=[];
  for(let s=0;;s+=hop){
    if(s+win>=n){out.push([Math.max(0,n-win),n]);break;}
    out.push([s,s+win]);
  }
  return out;
}
const corr=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s/(Math.sqrt(rms(a)*a.length*rms(b)*b.length)||1);};
// הדוברים בכל חלון יוצאים בסדר שרירותי: מיישרים כל חלון לקודם לפי הקטע המשותף, ומחברים בדעיכה הדרגתית
export function stitchChunks(plan,chunks,n){
  const k=chunks[0].length,res=Array.from({length:k},()=>new Float32Array(n)),w=new Float32Array(n);
  let prev=null;
  plan.forEach(([s,e],ci)=>{
    let c=chunks[ci].slice();
    if(prev){
      const [ps,pe]=prev.range,ov=Math.min(pe,e)-Math.max(ps,s);
      if(ov>0&&k===2){
        const pa=prev.c.map(x=>x.subarray(s-ps,s-ps+ov)),ca=c.map(x=>x.subarray(0,ov));
        const keep=corr(pa[0],ca[0])+corr(pa[1],ca[1]),swap=corr(pa[0],ca[1])+corr(pa[1],ca[0]);
        if(swap>keep)c=[c[1],c[0]];
      }
    }
    const len=e-s,ovIn=prev?Math.max(0,prev.range[1]-s):0;
    for(let i=0;i<len;i++){
      const g=ovIn>0&&i<ovIn?(i+0.5)/ovIn:1;
      for(let j=0;j<k;j++)res[j][s+i]+=c[j][i]*g;
      w[s+i]+=g;
    }
    // החלק של החלון הקודם בחפיפה מקבל את המשלים (1-g)
    if(ovIn>0){for(let i=0;i<ovIn;i++){const g=1-(i+0.5)/ovIn;for(let j=0;j<k;j++)res[j][s+i]+=prev.c[j][s-prev.range[0]+i]*g;w[s+i]+=g;}}
    prev={range:[s,e],c};
  });
  for(let i=0;i<n;i++)if(w[i]>0)for(let j=0;j<k;j++)res[j][i]/=w[i];
  return res;
}

// עמודות לגל הקול: n ערכים בין 0 ל-1 (השיא בכל קטע, מנורמל לשיא הגדול ביותר)
export function peaks(data,n=48){
  const out=new Array(n).fill(0);if(!data||!data.length)return out;
  const step=data.length/n;let mx=1e-9;
  for(let i=0;i<n;i++){
    let p=0;const a=Math.floor(i*step),b=Math.max(a+1,Math.floor((i+1)*step));
    for(let j=a;j<b&&j<data.length;j++){const v=Math.abs(data[j]);if(v>p)p=v;}
    out[i]=p;if(p>mx)mx=p;
  }
  return out.map(v=>v/mx);
}

// קובץ WAV (16 ביט, מונו) מתוך Float32Array, להורדה
export function encodeWav(data,rate=SEP_RATE){
  const n=data.length,buf=new ArrayBuffer(44+n*2),v=new DataView(buf);
  const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
  str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++){const s=Math.max(-1,Math.min(1,data[i]));v.setInt16(44+i*2,s<0?s*32768:s*32767,true);}
  return buf;
}
