// יישור סדר הדוברים של דף המקליט מול הפסקאות.
// הדף הוא רשימה של מי דיבר ובאיזה סדר (שורה לכל החלפת דובר). כל פסקה שייכת לשורה אחת בדף, והשורות רק מתקדמות.
// מחפשים את הרצף הזול ביותר: מעבר לשורה הבאה זול כשהתווית של התוכנה מתחלפת (החלפת דובר), שורה שדולגת עולה ביוקר (המקליט פספס),
// פסקה שהדובר שלה כבר ידוע חייבת להתאים לשורה (עוגן: בהכרח; החלטה של Claude: בעונש).
// rowsP: אדם לכל שורה בדף, labels: תווית תוכנה לכל פסקה, known: [{p,sure}|null] לכל פסקה, anchorAt: {פסקה: שורה}
// מחזיר {row:[שורה לכל פסקה], fill:[{i,p,dist,row}]} לפסקאות בלי שיוך, dist = מרחק מהפסקה הידועה הקרובה שמסכימה עם היישור
const INF=1e9,MAXD=6;
export function orderAlign({labels,known,rowsP,anchorAt}){
  const n=labels.length,T=rowsP.length;
  if(!n||!T)return {row:[],fill:[]};
  // עוגנים שאינם עולים בסדר נפסלים (שורה קודמת לעוגן קודם)
  const anc={};let lastRow=-1;
  Object.keys(anchorAt||{}).map(Number).sort((a,b)=>a-b).forEach(i=>{const r=anchorAt[i];if(r>=lastRow&&r<T){anc[i]=r;lastRow=r;}});
  const em=(j,t)=>{
    if(anc[j]!=null)return t===anc[j]?0:INF;
    const k=known[j];if(k&&k.p>=0&&rowsP[t]!==k.p)return k.sure?8:3;
    return 0;
  };
  const dp=new Float64Array(n*T).fill(INF),bk=new Int16Array(n*T).fill(-1);
  for(let t=0;t<T;t++){const e=em(0,t);if(e<INF)dp[t]=t*2.5+e;}
  for(let j=1;j<n;j++){
    const ch=labels[j]!==labels[j-1];
    for(let t=0;t<T;t++){
      const e=em(j,t);if(e>=INF)continue;
      let best=INF,from=-1;
      for(let d=0;d<=MAXD&&t-d>=0;d++){
        const pv=dp[(j-1)*T+t-d];if(pv>=INF)continue;
        const c=d===0?(ch?0.6:0):d===1?(ch?0:1):(d-1)*2.5+(ch?0:1);
        if(pv+c<best){best=pv+c;from=t-d;}
      }
      if(from>=0){dp[j*T+t]=best+e;bk[j*T+t]=from;}
    }
  }
  let bt=-1,bv=INF;for(let t=0;t<T;t++){if(dp[(n-1)*T+t]<bv){bv=dp[(n-1)*T+t];bt=t;}}
  if(bt<0)return {row:[],fill:[]};
  const row=new Array(n);let t=bt;
  for(let j=n-1;j>=0;j--){row[j]=t;t=bk[j*T+t];if(t<0&&j>0)return {row:[],fill:[]};}
  // הפסקאות הידועות שמסכימות עם היישור (או עוגן): נקודות ייחוס לבטחון
  const agree=[];for(let j=0;j<n;j++){if(anc[j]!=null||(known[j]&&known[j].p>=0&&known[j].p===rowsP[row[j]]))agree.push(j);}
  const fill=[];
  for(let j=0;j<n;j++){
    if(known[j]&&known[j].p>=0)continue;
    let dist=1e9;for(const a of agree){const d=Math.abs(a-j);if(d<dist)dist=d;else if(a>j)break;}
    fill.push({i:j,p:rowsP[row[j]],dist,row:row[j]});
  }
  return {row,fill};
}
