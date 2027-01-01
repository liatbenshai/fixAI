// המשכיות ברצף: התוכנה נותנת לכל קטע קול תווית, ורצף של פסקאות צמודות עם אותה תווית הוא בדרך כלל אותו אדם מדבר ברצף.
// פסקה בלי שיוך בתוך רצף כזה, שבו כל הפסקאות המשויכות הן של אדם אחד, מקבלת אותו אדם (הצעה צהובה).
// labels: תווית לכל פסקה, ps: מספר אדם לכל פסקה (-1 = בלי שיוך). מחזיר {fill:[p או -1], runs:[{a,b,p}]}
export function runFill(labels,ps){
  const fill=ps.map(()=>-1);const runs=[];
  let a=0;
  while(a<labels.length){
    let b=a;while(b+1<labels.length&&labels[b+1]===labels[a])b++;
    const set=new Set();let n=0;
    for(let i=a;i<=b;i++)if(ps[i]>=0){set.add(ps[i]);n++;}
    if(set.size===1&&n>=1&&b>a){const p=[...set][0];for(let i=a;i<=b;i++)if(ps[i]<0){fill[i]=p;}runs.push({a,b,p});}
    a=b+1;
  }
  return {fill,runs};
}
