// השלמה לפי תווית התוכנה: פסקה בלי ראיה (p=-1) שהתווית שלה (Speaker 2) הוכחה בפסקאות אחרות כשייכת לאדם אחד
// (לפחות 2 פסקאות בטוחות, ו-80% מהבטוחות מאותו אדם) מקבלת אותו אדם, תמיד לא בטוח (פס צהוב) ועם הסבר.
// result[i]={p,sure,...} או null. מחזיר {filled, map}
export function fillByLabel(lines,result){
  const by={};
  lines.forEach((l,i)=>{const r=result[i];if(r&&r.p>=0&&r.sure){const m=by[l.speaker]||(by[l.speaker]={});m[r.p]=(m[r.p]||0)+1;}});
  const map={};
  Object.entries(by).forEach(([lab,m])=>{
    const e=Object.entries(m).sort((a,b)=>b[1]-a[1]),tot=e.reduce((s,x)=>s+x[1],0);
    if(e[0][1]>=2&&e[0][1]/tot>=0.8)map[lab]={p:+e[0][0],n:e[0][1],tot};
  });
  let filled=0;
  lines.forEach((l,i)=>{
    const r=result[i],mp=map[l.speaker];
    if(!mp||(r&&r.p>=0))return;
    result[i]={p:mp.p,sure:false,why:'אין ראיה בפסקה עצמה. התווית של התוכנה ('+l.speaker+') שייכת לאותו אדם ב-'+mp.n+' פסקאות מוכחות אחרות',mixed:!!(r&&r.mixed),byLabel:true};
    filled++;
  });
  return {filled,map};
}
