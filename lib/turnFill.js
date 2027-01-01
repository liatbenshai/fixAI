// היגיון של מי שמתמללת שיחה: שתי הכללים של ליאת, כהצעה צהובה בלבד ורק כשיש שני אנשים ברורים סביב.
// 1. דו שיח: פסקה ארוכה, שתיים-שלוש מילים, פסקה ארוכה, שתיים-שלוש מילים וכן הלאה = שני אנשים מתחלפים.
// 2. העברת רשות דיבור ("בבקשה", "תודה, גב' X"): הפסקה הבאה היא דובר אחר.
// ps: אדם לכל פסקה (-1 = בלי שיוך), words: מספר מילים, texts: הטקסט (לכלל 2). מחזיר [{i,p,rule}]
const WIN=6, SHORT=5;
export const HANDOVER=/(בבקשה|הרשות|תמשיכ?י?|תמשיכו|נעבור|מה דעתך|מה דעתכם|תודה,? (גב|מר|עו"ד|אדוני|גברתי|ד"ר|פרופ)|אני מעביר|אני מעבירה)/;
const wc=s=>String(s||'').split(/\s+/).filter(Boolean).length;
export function turnFill(ps,words,texts){
  const out=[],n=ps.length;
  const around=k=>{const m={};for(let j=Math.max(0,k-WIN);j<=Math.min(n-1,k+WIN);j++)if(j!==k&&ps[j]>=0)(m[ps[j]]=m[ps[j]]||[]).push(j-k);return m;};
  for(let k=0;k<n;k++){
    if(ps[k]>=0)continue;
    const m=around(k),ids=Object.keys(m);
    if(ids.length!==2)continue;
    // כלל 1: קצרה בין שתי פסקאות ארוכות יותר של אותו אדם, וכל הסביבה מתחלפת בדיוק
    if(k>0&&k<n-1&&ps[k-1]>=0&&ps[k-1]===ps[k+1]&&words[k]<=SHORT&&words[k-1]>words[k]&&words[k+1]>words[k]){
      const A=ps[k-1],B=+ids.find(x=>+x!==A);
      if(B!=null&&!isNaN(B)&&m[A]&&m[B]&&m[A].length>=2&&m[B].length>=1&&m[A].every(d=>Math.abs(d)%2===1)&&m[B].every(d=>Math.abs(d)%2===0)){out.push({i:k,p:B,rule:'dialog',was:A});continue;}
    }
    // כלל 2: הפסקה הקודמת קצרה ומעבירה רשות דיבור, הפסקה הזו היא של האדם השני מבין השניים
    if(k>0&&ps[k-1]>=0&&words[k-1]<=12&&HANDOVER.test(texts[k-1]||'')&&m[ps[k-1]]){
      const other=+ids.find(x=>+x!==ps[k-1]);
      if(!isNaN(other)){out.push({i:k,p:other,rule:'handover',was:ps[k-1]});}
    }
  }
  return out;
}
export const turnWhy=(r,name)=>r.rule==='dialog'
  ?'אין ראיה בפסקה עצמה. פסקה קצרה בין שתי פסקאות ארוכות יותר של '+name+', ובסביבה רק שני אנשים שמתחלפים: מבנה של דו שיח'
  :'אין ראיה בפסקה עצמה. הפסקה שלפניה מעבירה את רשות הדיבור, אז זה אדם אחר, ובסביבה יש רק שני אנשים';
export {wc};
