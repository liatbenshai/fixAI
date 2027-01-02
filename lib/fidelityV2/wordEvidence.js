// השוואה לשונית, לא זיהוי מה נאמר בהקלטה. צמצום הבדלי פיסוק בלבד; אין השמטת מילים חוזרות.
import {overlapTags} from '../speakerV2/overlapMarks.js';
const TAG=/[\[(]\s*(?:inaudible|unintelligible|unclear|indistinct|לא ברור|לא נשמע|לא שומעים|laughter|laughs|laughing|laugh|צחוק|צוחק(?:ת)?|crying|cries|sobbing|בכי|בוכה|sighs?|sighing|אנחה|נאנח(?:ת)?|coughs?|coughing|שיעול|משתעל(?:ת)?|applause|clapping|מחיאות כפיים|music|מוזיקה|silence|pause|שקט)\s*[\])]/gi;
const TS=/[\[(]\s*\d{1,2}(?::\d{1,2}){1,2}\s*[\])]/g;
const WORD=/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['"״׳][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu;
const spaces=m=>' '.repeat(m.length);
export function speechWords(text){
  const s=String(text||'');
  let masked=s.replace(TAG,spaces).replace(TS,spaces).replace(/\uE000[^\uE001]*\uE001/g,spaces).replace(/[\uE002\u2066-\u2069]/g,' ');
  for(const hit of overlapTags(masked))masked=masked.slice(0,hit.start)+spaces(hit.text)+masked.slice(hit.end);
  return [...masked.matchAll(WORD)].map(m=>({word:m[0].normalize('NFC').replace(/[\u0591-\u05bd\u05bf-\u05c7]/g,'').replace(/״/g,'"').replace(/׳/g,"'").toLowerCase(),text:m[0],at:m.index,len:m[0].length})).filter(w=>w.word);
}
const critical=new Set(['לא','אין','בלי','כן','אלא','רק','אולי','אם','עם','מעולם','לעולם','אסור','מותר','חובה','אפשר','חייב','חייבת']);
export const isFiller=w=>/^(?:אה+|אמ+|אהמ+|אהם|הממ+|אממ+)$/.test(w);
export const isCritical=w=>critical.has(w)||isFiller(w)||/\d/.test(w);
const repeats=ws=>ws.some((w,i)=>i>0&&w===ws[i-1]);
export function changeRisk(before,after){
  if(before.join(' ')===after.join(' '))return [];
  const risks=[];
  if([...before,...after].some(isCritical))risks.push('משמעות / היסוס / מספר');
  if(before.length!==after.length)risks.push('שינוי מספר מילים');
  if(repeats(before)||repeats(after))risks.push('חזרה');
  return risks;
}
