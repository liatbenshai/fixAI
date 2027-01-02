import {similarity} from './vectors.js';
import {UNKNOWN_PREFIX,isProvisional} from './policy.js';

// קיבוץ שמרני: כל זוג בקבוצה חייב להיות דומה, לא רק שרשרת של קולות.
export function groupUnknowns(candidates,usedNames,policy){
  const groups=[];
  for(const s of candidates){
    const matches=groups.filter(g=>g.every(other=>similarity(s.v,other.v)>=policy.clusterSimilarity));
    // התאמה ליותר מקבוצה אחת אינה הכרעה בטוחה.
    if(matches.length===1)matches[0].push(s);
    else if(!matches.length)groups.push([s]);
  }
  const used=new Set(usedNames),proposals=[];
  let n=1;
  for(const g of groups){
    // אין לפתוח דובר חלופי לקבוצה זמנית שכבר נוצרה בריצה קודמת.
    if(g.length<policy.minCluster||g.some(s=>isProvisional(s.line.speaker)))continue;
    while(used.has(UNKNOWN_PREFIX+n))n++;
    const name=UNKNOWN_PREFIX+n++;used.add(name);
    for(const s of g){
      const reference=g.find(other=>other!==s).it;
      proposals.push({i:s.it.i,best:name,reference,referenceKind:'cluster',groupSize:g.length});
    }
  }
  return proposals;
}
