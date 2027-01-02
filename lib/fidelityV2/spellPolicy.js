import {speechWords,changeRisk} from './wordEvidence.js';
// בלי הקלטה אין להוסיף או להשמיט מילים; פיצול/חיבור מותר כהצעה רק כשהאותיות זהות.
export function assessSpellProposal(wrong,right){
  if(typeof wrong!=='string'||typeof right!=='string'||/[\[\]()]/.test(wrong+right)||/-,|--/.test(wrong+right))return null;
  const a=speechWords(wrong).map(x=>x.word),b=speechWords(right).map(x=>x.word);
  if(!a.length||!b.length||a.length>3||b.length>3||a.join(' ')===b.join(' '))return null;
  if(a.length!==b.length&&a.join('')!==b.join(''))return null;
  return {reviewOnly:true,risks:changeRisk(a,b)};
}
export function inAnnotation(text,at,len){
  return [...text.matchAll(/\[[^\]]*\]|\([^)]*\)/g)].some(m=>at<m.index+m[0].length&&at+len>m.index);
}
