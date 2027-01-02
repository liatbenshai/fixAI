// מתמטיקה מבודדת; וקטור פגום אינו ראיה.
export function unit(v,dimensions){
  if(!Array.isArray(v)||!v.length||v.length!==dimensions||!v.every(Number.isFinite))return null;
  const n=Math.hypot(...v);
  return n>0&&Number.isFinite(n)?v.map(x=>x/n):null;
}
export const similarity=(a,b)=>Math.max(-1,Math.min(1,a.reduce((s,x,i)=>s+x*b[i],0)));
export function center(samples,dimensions){
  const sum=Array(dimensions).fill(0);
  for(const {v} of samples)v.forEach((x,i)=>{sum[i]+=x;});
  return unit(sum,dimensions);
}
