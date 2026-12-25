// זיהוי דוברים לפי קול: משווים טביעת קול של כל פסקה לטביעות של פסקאות מאומתות (✔) של כל דובר.
// רק הצעות: מה שלא ברור נשאר כמו שהוא. הספים נקבעו בבדיקה על 20 דקות של ישיבה (קטעים 4 שניות ומעלה: 32 מתוך 32 נכון; 2.5-4 שניות: 8 מתוך 10; קצרים מ-2.5: לא אמין).
export const MIN_SEG=2.5;      // פסקה קצרה מזה לא נבדקת
export const MAX_WIN=8;        // כמה שניות מהפסקה נשלחות לשרת
export const SUGGEST_MIN=3.5;  // פסקה קצרה מזה אף פעם לא מוצעת לשינוי
export const MARGIN=0.12;      // מרווח מינימלי בין הדובר הדומה ביותר לשני
export const BATCH=10;

// lines: [{t,speaker,ver,text}] לפי סדר התמליל. end = משך ההקלטה (אם ידוע)
// מחזיר [{i,a,b,d}]: a..b הקטע שנשלח (פנימי, בלי שולי הפסקה כי הזמנים שם מוערכים), d = אורך הפסקה
export function planSegments(lines,end){
  const out=[];
  lines.forEach((l,i)=>{
    if(!l.speaker||l.t==null)return;
    let nxt=null;for(let k=i+1;k<lines.length;k++){if(lines[k].t!=null&&lines[k].t>l.t){nxt=lines[k].t;break;}}
    const lim=nxt!=null?nxt:(end!=null&&end>l.t?end:l.t+MAX_WIN);
    const d=lim-l.t;if(d<MIN_SEG)return;
    const a=l.t+0.1*d,b=Math.min(lim-0.1*d,a+MAX_WIN);
    if(b-a<2)return;
    out.push({i,a:Math.round(a*100)/100,b:Math.round(b*100)/100,d:Math.round(d*10)/10});
  });
  return out;
}
const norm=v=>{const n=Math.sqrt(v.reduce((s,x)=>s+x*x,0))||1;return v.map(x=>x/n);};
const dot=(a,b)=>{let s=0;for(let k=0;k<a.length;k++)s+=a[k]*b[k];return s;};
export function centroid(vs){
  const m=new Array(vs[0].length).fill(0);vs.forEach(v=>{for(let k=0;k<m.length;k++)m[k]+=v[k];});
  return norm(m);
}
// items = תוצאת planSegments, embs = וקטור לכל פריט, lines = כמו ב-planSegments
// מחזיר {ok, why, names:{דובר:מספר פסקאות מאומתות}, rows:[{i,speaker,best,margin,d,status}]}
// status: same (הקול תואם), diff (הקול מתאים לדובר אחר, הצעה), unsure (לא ברור או קצר מדי), ver (מאומתת, משמשת בסיס)
export function classify(lines,items,embs){
  const by={},names={};
  items.forEach((it,k)=>{const l=lines[it.i];if(l.ver&&embs[k]){(by[l.speaker]=by[l.speaker]||[]).push(embs[k]);names[l.speaker]=(names[l.speaker]||0)+1;}});
  const cent={};Object.keys(by).forEach(n=>{cent[n]=centroid(by[n]);});
  if(Object.keys(cent).length<2)return {ok:false,why:'צריך פסקאות מאומתות ✔ (באורך שלוש שניות לפחות) של שני דוברים לפחות, כדי שיהיה למה להשוות.',names,rows:[]};
  const rows=[];
  items.forEach((it,k)=>{
    const l=lines[it.i];if(!embs[k])return;
    if(l.ver){rows.push({i:it.i,speaker:l.speaker,best:l.speaker,margin:1,d:it.d,status:'ver'});return;}
    const sc=Object.keys(cent).map(n=>[n,dot(cent[n],norm(embs[k]))]).sort((x,y)=>y[1]-x[1]);
    const margin=sc[0][1]-sc[1][1],best=sc[0][0];
    let status='unsure';
    if(margin>=MARGIN&&it.d>=SUGGEST_MIN)status=best===l.speaker?'same':'diff';
    rows.push({i:it.i,speaker:l.speaker,best,margin:Math.round(margin*100)/100,d:it.d,status});
  });
  return {ok:true,names,rows};
}
