// מדידות אות גולמי, אינן מודדות מרחק מהמיקרופון ואינן מזהות דובר.
const QUIET=0.008,CLIP=0.03;
export function clipQuality(data,a,b,base=0,rate=16000){
  const start=Math.max(0,Math.floor((a-base)*rate)),end=Math.min(data.length,Math.floor((b-base)*rate));
  let n=0,sq=0,clipped=0;
  for(let i=start;i<end;i++){
    const x=data[i];
    if(!Number.isFinite(x))return {usable:false,reason:'דגימת שמע פגומה'};
    n++;sq+=x*x;if(Math.abs(x)>=0.99)clipped++;
  }
  if(!n)return {usable:false,reason:'דגימת שמע ריקה'};
  const rms=Math.sqrt(sq/n),clipRatio=clipped/n;
  if(rms<QUIET)return {usable:false,reason:'עוצמת שמע נמוכה מאוד',rms,clipRatio};
  if(clipRatio>=CLIP)return {usable:false,reason:'חשד לעיוות עקב רוויה',rms,clipRatio};
  return {usable:true,rms,clipRatio};
}
