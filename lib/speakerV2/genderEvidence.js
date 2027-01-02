import {genderHits} from '../gender.js';
import {overlapOf} from './overlapMarks.js';
import {inAnnotation} from '../fidelityV2/spellPolicy.js';

const valid=g=>g==='m'||g==='f';
const other=g=>g==='m'?'f':'m';
// ציטוט או דיבור מצוטט אפשרי: אין לפרש את הגוף הראשון כאילו הוא בהכרח של הדובר.
function inQuote(text,at){
  let open=null;
  const close={'"':'"','״':'״','“':'”','«':'»'};
  for(let i=0;i<at;i++){
    const c=text[i],prev=text[i-1]||' ',next=text[i+1]||' ';
    if(open&&c===close[open]){if(!(/[א-ת]/.test(prev)&&/[א-ת]/.test(next)))open=null;}
    else if(!open&&close[c]&&/[\s,:;([{]/.test(prev))open=c;
  }
  return !!open;
}
function quotedBefore(text,at){
  const before=text.slice(0,at);
  const clause=before.slice(Math.max(before.lastIndexOf('.'),before.lastIndexOf('?'),before.lastIndexOf('!'))+1);
  return inQuote(text,at)||/(?:^|[^א-ת])(?:אמרה?|אמרתי|אמרו|אומרת?|אמרתם|ענתה?|עניתי|ענו|כתבה?|כתבתי|ציטטה?|ציטטתי|שאלה?|שאלתי)(?![א-ת])/u.test(clause);
}
export function selfGender(text){
  const out=[];
  for(const expected of ['m','f'])for(const h of genderHits(text,expected)){
    if(!quotedBefore(text,h.start)&&!inAnnotation(text,h.start,h.end-h.start))out.push({...h,gender:other(expected),expected});
  }
  return out.sort((a,b)=>a.start-b.start);
}
export function rosterGenders(roster){
  const values=new Map();
  for(const p of roster||[]){
    if(!p.name||!valid(p.gender))continue;
    if(!values.has(p.name))values.set(p.name,new Set());
    values.get(p.name).add(p.gender);
  }
  return name=>values.get(name)?.size===1?[...values.get(name)][0]:null;
}
// ראיות נפרדות. לא מציעים שם או משנים מין/מלל רק בגלל תדר או הטקסט.
export function genderEvidence(line,voice,genderOf,leads=[]){
  if(!line?.speaker||overlapOf(line))return null;
  const assigned=genderOf(line.speaker);
  const matched=voice?.referenceKind==='verified'?voice.best:null;
  const matchedGender=matched?genderOf(matched):null;
  const pitch=voice?.clip?.quality?.usable===false?null:voice?.clip?.pitch||null;
  const acoustic=pitch?.tendency||null;
  const known=line.ver===true?assigned:matchedGender||assigned;
  const labelConflict=!!(assigned&&matchedGender&&assigned!==matchedGender);
  const voiceConflict=!!(known&&acoustic&&known!==acoustic);
  const expected=known||acoustic;
  const context=leads.filter(e=>e.name&&valid(genderOf(e.name))).map(e=>({name:e.name,gender:genderOf(e.name),source:e.source}));
  const contextConflict=!!(expected&&context.some(e=>e.gender!==expected));
  const hits=selfGender(line.text||'');
  const repair=hits.some(h=>{
    const next=String(line.text).slice(h.end).match(/^[\s,.…;:–—-]+(?:(?:אה+|אמ+|סליחה)[\s,.…;:–—-]+)?([א-ת]+)(?![א-ת])/);
    return next?.[1]===h.fix;
  });
  const mixed=repair||(hits.some(h=>h.gender==='m')&&hits.some(h=>h.gender==='f'));
  const mismatches=expected?hits.filter(h=>h.gender!==expected):[];
  if(!mismatches.length&&!labelConflict&&!voiceConflict&&!contextConflict&&!mixed&&!(!known&&acoustic))return null;
  return {assigned,matched,matchedGender,verified:line.ver===true,pitch,acoustic,expected,
    basis:line.ver===true&&assigned?'verified':matchedGender?'matched':assigned?'label':acoustic?'pitch':null,
    labelConflict,voiceConflict,contextConflict,context,mixed,hits,
    // החלופה לשמיעה בלבד. כשהראיות סותרות אין המלצה לשינוי המילה.
    candidates:!labelConflict&&!voiceConflict&&!contextConflict&&!mixed?mismatches.map(h=>({word:h.word,fix:h.fix,start:h.start,end:h.end})):[],
    mismatches};
}
