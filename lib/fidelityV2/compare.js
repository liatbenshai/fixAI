import {diffTokens} from '../diffTokens.js';
import {speechWords,changeRisk} from './wordEvidence.js';

export const flattenSpeech=rows=>rows.flatMap((r,i)=>r.skip?[]:speechWords(r.text).map(w=>({...w,row:r.row??i,t:r.t??null})));
const textOf=ws=>ws.map(w=>w.text).join(' ');
const LIMIT=250;
// המיקום מחושב לפי המסמך הנוכחי. במקרה של השמטה, עוגן משוער במילה הסמוכה.
export function compareSpeech(source,target,limit=LIMIT){
  const A=flattenSpeech(source),B=flattenSpeech(target);
  const parts=diffTokens(A.map(x=>x.word),B.map(x=>x.word));
  const totals={missing:0,added:0,replaced:0,groups:0,sensitive:0,sourceWords:A.length,targetWords:B.length};
  let a=0,b=0,changes=[],part=0;
  while(part<parts.length){
    const d=parts[part];
    if(!d.removed&&!d.added){a+=d.count;b+=d.count;part++;continue;}
    const startA=a,startB=b;
    while(part<parts.length&&(parts[part].removed||parts[part].added)){
      const p=parts[part++];if(p.removed)a+=p.count;if(p.added)b+=p.count;
    }
    const left=A.slice(startA,a),right=B.slice(startB,b);
    const kind=left.length&&right.length?'replacement':left.length?'missing':'added';
    if(kind==='replacement')totals.replaced++;else if(kind==='missing')totals.missing+=left.length;else totals.added+=right.length;
    totals.groups++;
    const risks=changeRisk(left.map(w=>w.word),right.map(w=>w.word));
    if(left.length||right.length){
      const around=A.slice(Math.max(0,startA-2),Math.min(A.length,a+2)).map(w=>w.word);
      if((left.length!==right.length)&&around.some((w,i)=>i>0&&w===around[i-1])&&!risks.includes('חזרה'))risks.push('חזרה');
    }
    if(risks.length)totals.sensitive++;
    const anchor=right[0]||B[startB]||B[startB-1];
    if(changes.length<limit)changes.push({kind,before:textOf(left),after:textOf(right),risks,
      row:anchor?.row??null,t:anchor?.t??left[0]?.t??null,approx:!right.length,
      at:anchor?.at??0,len:right[0]?.len??0,context:textOf(B.slice(Math.max(0,startB-3),Math.min(B.length,b+3)))});
  }
  return {totals,changes,omitted:totals.groups-changes.length};
}
export function compareFlat(before,after,limit=0){
  return compareSpeech([{text:before}],[{text:after}],limit);
}
