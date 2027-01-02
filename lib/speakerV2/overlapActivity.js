// רמז בלבד מפלט הפרדה גולמי לפני איזון עוצמות. רעש/הד ושאריות הפרדה
// עלולים להטעות. אין כאן זיהוי דיבור, דוברים, מילים או חותמות מדויקות.
export const ACTIVITY_POLICY=Object.freeze({frameSeconds:0.2,minFrames:2,minRms:0.008,relativeRms:0.12,maxCorrelation:0.8});
function frameStats(a,b,start,end){
  let aa=0,bb=0,ab=0;
  for(let i=start;i<end;i++){
    if(!Number.isFinite(a[i])||!Number.isFinite(b[i]))return null;
    aa+=a[i]*a[i];bb+=b[i]*b[i];ab+=a[i]*b[i];
  }
  return {a:Math.sqrt(aa/(end-start)),b:Math.sqrt(bb/(end-start)),correlation:aa&&bb?Math.abs(ab)/Math.sqrt(aa*bb):1};
}
export function possibleCoactivity(srcs,rate=16000,policy=ACTIVITY_POLICY){
  if(srcs?.length!==2||!srcs[0]?.length||srcs[0].length!==srcs[1]?.length||!Number.isFinite(rate)||rate<=0)return [];
  const [a,b]=srcs,n=a.length,step=Math.max(1,Math.round(rate*policy.frameSeconds));
  const frames=[];
  for(let i=0;i+step<=n;i+=step){
    const f=frameStats(a,b,i,i+step);
    if(!f)return [];
    frames.push(f);
  }
  const max=frames.reduce((v,f)=>Math.max(v,f.a,f.b),0);
  const floor=Math.max(policy.minRms,policy.relativeRms*max);
  const hints=[];let start=null;
  for(let i=0;i<=frames.length;i++){
    const f=frames[i];
    if(f&&Math.min(f.a,f.b)>=floor&&f.correlation<=policy.maxCorrelation){if(start===null)start=i;}
    else if(start!==null){
      if(i-start>=policy.minFrames)hints.push({start:start*step/rate,end:i*step/rate});
      start=null;
    }
  }
  return hints;
}

// עשיריות שנייה נדרשות להצגת התערבות קצרה.
export function activityTime(seconds){
  const n=Math.round(Math.max(0,seconds)*10),m=Math.floor(n/600),s=Math.floor(n%600/10);
  return m+':'+String(s).padStart(2,'0')+'.'+String(n%10);
}
