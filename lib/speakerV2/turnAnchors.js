import {overlapOf} from './overlapMarks.js';
// ראיה עצמאית לרצף: לא נעזרים בשם הלא מאומת שכבר כתוב בתמליל,
// ולא בראיות רצף שנוצרו באותה הרצה. דף מקליט לבדו אינו הוכחת דובר ביניים.
export function independentTurnAnchor(line,row,content,sheet=[]){
  if(overlapOf(line))return null;
  if(line?.ver===true&&line.speaker)return {name:line.speaker,kind:'verification'};
  const strong=row?.referenceKind==='verified'&&row.clip?.quality?.usable!==false?row.best:null;
  const direct=content?.name||null;
  const evidence=[strong,direct].filter(Boolean);
  if(!evidence.length||new Set(evidence).size!==1)return null;
  if((content&&!content.name)||sheet.some(s=>!s.name||s.name!==evidence[0]))return null;
  if(row?.memoryPreferred&&row.memoryPreferred!==evidence[0])return null;
  return {name:evidence[0],kind:strong?'voice':'content'};
}
