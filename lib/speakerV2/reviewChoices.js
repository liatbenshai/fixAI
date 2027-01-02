// אישור מפורש של אפשרות שהוצגה. לא מקבלים שינוי של פסקה מאומתת או שם שלא הוצע.
export function approvedChoices(review,requests){
  const byIndex=new Map(review.map(r=>[r.i,r])),seen=new Set(),chosen=[];
  for(const request of requests){
    const r=byIndex.get(request?.i);
    if(!r||r.verified||r.overlap||seen.has(r.i)||!r.options.includes(request.target)||request.target===r.speaker)continue;
    seen.add(r.i);
    chosen.push({...r,best:request.target,referenceKind:r.cluster?.name===request.target?'cluster':undefined});
  }
  return chosen;
}
