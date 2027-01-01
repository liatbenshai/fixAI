// השלמה לפי תווית התוכנה: פסקה בלי ראיה (p=-1) שהתווית שלה (Speaker 2) שייכת לאדם אחד בבירור בפסקאות אחרות
// מקבלת אותו אדם, תמיד לא בטוח (פס צהוב) ועם הסבר. הוכחה = פסקה בטוחה, או (כשאין מספיק בטוחות) כל פסקה משויכת.
// result[i]={p,sure,...} או null. מחזיר {filled, map}
export function fillByLabel(lines,result){
  const build=onlySure=>{
    const by={};
    lines.forEach((l,i)=>{const r=result[i];if(r&&r.p>=0&&(!onlySure||r.sure)){const m=by[l.speaker]||(by[l.speaker]={});m[r.p]=(m[r.p]||0)+1;}});
    const map={};
    Object.entries(by).forEach(([lab,m])=>{
      const e=Object.entries(m).sort((a,b)=>b[1]-a[1]),tot=e.reduce((s,x)=>s+x[1],0);
      if(e[0][1]>=(onlySure?2:6)&&e[0][1]/tot>=(onlySure?0.8:0.9))map[lab]={p:+e[0][0],n:e[0][1],tot,sure:onlySure};
    });
    return map;
  };
  const strong=build(true),weak=build(false);
  const map={...weak,...strong};
  let filled=0;
  lines.forEach((l,i)=>{
    const r=result[i],mp=map[l.speaker];
    if(!mp||(r&&r.p>=0))return;
    result[i]={p:mp.p,sure:false,why:'אין ראיה בפסקה עצמה. התווית של התוכנה ('+l.speaker+') שייכת לאותו אדם ב-'+mp.n+' פסקאות אחרות'+(mp.sure?' מוכחות':''),mixed:!!(r&&r.mixed),byLabel:true};
    filled++;
  });
  return {filled,map};
}
