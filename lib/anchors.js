// נקודות עיגון בתוך פסקה: [חלק יחסי 0..1, זמן בשניות].
// raw: נקודות מהשורות המקוריות של התמלול. manual: הסימון הידני של ליאת (data-a="ratio:time;...").
// הסימון הידני תמיד מנצח: אם נקודה מהשורות המקוריות סותרת אותו (כי הטקסט נערך והיחסים זזו), היא זו שנופלת.
export function parseManual(str){
  const out=[];
  String(str||'').split(';').forEach(s=>{const [r,t]=s.split(':').map(Number);if(r>0&&r<1&&t>=0)out.push([r,t]);});
  return out.sort((x,y)=>x[0]-y[0]);
}
export function formatManual(pts){return pts.map(([r,t])=>r.toFixed(3)+':'+t.toFixed(1)).join(';');}
// מוסיף סימון: מחליף סימון קרוב באותו מקום בטקסט
export function addManual(str,f,t){
  const keep=parseManual(str).filter(([r])=>Math.abs(r-f)>0.03);
  keep.push([+f.toFixed(3),+t.toFixed(1)]);
  return formatManual(keep.sort((x,y)=>x[0]-y[0]));
}
export function mergeAnchors(raw,manualStr,t0,t1){
  // סימונים ידניים: רק כאלה שהזמן שלהם עולה עם המיקום ונמצא בתוך הפסקה
  const man=[];
  for(const [r,t] of parseManual(manualStr)){
    if(t<t0-0.5||t>t1+0.5)continue;
    if(man.length&&t<man[man.length-1][1])continue;
    man.push([r,Math.min(t1,Math.max(t0,t))]);
  }
  const all=[...man];
  // נקודות מקוריות נכנסות רק אם הן לא סותרות סימון ידני (גם במיקום וגם בזמן)
  for(const [r,t] of (raw||[])){
    if(r<=0||r>=1)continue;
    const ok=man.every(([mr,mt])=>r<mr?t<=mt:t>=mt);
    if(ok)all.push([r,t]);
  }
  if(!all.length)return null;
  all.sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
  const out=[[0,t0]];
  for(const p of all)if(p[1]>=out[out.length-1][1]&&p[0]>out[out.length-1][0]&&p[1]<=t1)out.push(p);
  out.push([1,t1]);
  return out;
}
// חלק יחסי -> זמן, וההפך
export function timeFromFrac(pts,f,t0,t1){
  if(pts)for(let k=0;k<pts.length-1;k++){const [r0,a0]=pts[k],[r1,a1]=pts[k+1];if(f>=r0&&f<=r1)return a0+(a1-a0)*(r1>r0?(f-r0)/(r1-r0):0);}
  return t0+(t1-t0)*f;
}
export function fracFromTime(pts,t,t0,t1){
  if(pts)for(let k=0;k<pts.length-1;k++){const [r0,a0]=pts[k],[r1,a1]=pts[k+1];if(t>=a0&&t<=a1)return r0+(r1-r0)*(a1>a0?(t-a0)/(a1-a0):0);}
  return Math.min(1,Math.max(0,(t-t0)/(t1-t0)));
}
