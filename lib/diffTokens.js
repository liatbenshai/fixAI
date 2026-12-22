// השוואת שני מערכי מילים, באותו מבנה של diffArrays מהספרייה diff, אבל מהירה גם בתמליל של שעות.
// diffArrays רגילה איטית ביחס ישר למספר השינויים: ב-126 אלף מילים (6.5 שעות) ו-5% שינויים זה 18 שניות,
// ו-15% כבר 7 דקות והדפדפן נתקע. כאן קודם מוצאים "עוגנים" (רצף של K מילים שמופיע בדיוק פעם אחת בכל צד,
// בסדר עולה), ורק בין עוגן לעוגן מריצים diffArrays. בין עוגנים יש לרוב כמה מילים בודדות.
import {diffArrays} from 'diff';

const K=5;                // אורך רצף העוגן
const GAP_MAX_EDITS=1500; // מקטע בלי עוגנים שדורש יותר שינויים מזה נחשב כהחלפה שלמה (תקרת זמן)
const SMALL=3000;         // עד כאן מריצים diffArrays ישר, בלי עוגנים

function grams(T){
  const m=new Map();
  for(let i=0;i+K<=T.length;i++){
    const k=T.slice(i,i+K).join('\u0001');
    const e=m.get(k);
    if(e)e.n++;else m.set(k,{i,n:1});
  }
  return m;
}
// הרצף הארוך ביותר שעולה ב-b, מתוך זוגות [a,b] שכבר ממוינים לפי a
function lis(pairs){
  const tail=[],prev=new Array(pairs.length).fill(-1);
  for(let x=0;x<pairs.length;x++){
    let lo=0,hi=tail.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(pairs[tail[mid]][1]<pairs[x][1])lo=mid+1;else hi=mid;}
    if(lo>0)prev[x]=tail[lo-1];
    tail[lo]=x;
  }
  const out=[];
  for(let x=tail.length?tail[tail.length-1]:-1;x>=0;x=prev[x])out.push(pairs[x]);
  return out.reverse();
}

export function diffTokens(A,B){
  if(A.length<=SMALL&&B.length<=SMALL)return diffArrays(A,B);
  const parts=[];
  const equal=(a0,a1)=>{
    if(a1<=a0)return;
    const last=parts[parts.length-1];
    if(last&&!last.added&&!last.removed){last.count+=a1-a0;last.value=last.value.concat(A.slice(a0,a1));}
    else parts.push({count:a1-a0,value:A.slice(a0,a1)});
  };
  const gap=(a0,a1,b0,b1)=>{
    if(a0===a1&&b0===b1)return;
    const X=A.slice(a0,a1),Y=B.slice(b0,b1);
    let d=X.length&&Y.length?diffArrays(X,Y,{maxEditLength:GAP_MAX_EDITS}):null;
    if(!d){
      d=[];
      if(X.length)d.push({count:X.length,removed:true,value:X});
      if(Y.length)d.push({count:Y.length,added:true,value:Y});
    }
    parts.push(...d);
  };
  // תחילת וסוף זהים
  let s=0;while(s<A.length&&s<B.length&&A[s]===B[s])s++;
  let e=0;while(e<A.length-s&&e<B.length-s&&A[A.length-1-e]===B[B.length-1-e])e++;
  equal(0,s);
  const a0=s,a1=A.length-e,b0=s,b1=B.length-e;
  const MA=grams(A.slice(a0,a1)),MB=grams(B.slice(b0,b1));
  const pairs=[];
  MA.forEach((v,k)=>{const w=MB.get(k);if(v.n===1&&w&&w.n===1)pairs.push([v.i+a0,w.i+b0]);});
  pairs.sort((x,y)=>x[0]-y[0]);
  let pa=a0,pb=b0;
  for(const [ia,ib] of lis(pairs)){
    if(ia>=pa&&ib>=pb){gap(pa,ia,pb,ib);equal(ia,ia+K);pa=ia+K;pb=ib+K;}
    else if(ia-ib===pa-pb&&ia+K>pa){equal(pa,ia+K);pb+=ia+K-pa;pa=ia+K;}   // עוגן שחופף לקודם, על אותו אלכסון
  }
  gap(pa,a1,pb,b1);
  equal(a1,A.length);
  return parts;
}
