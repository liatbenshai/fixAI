import {words} from './identity.js';

// אמירה מפורשת בלבד, לא ניחוש מתפקיד או מילות מפתח.
const NAME_PREFIX=/^(?:שמי|קוראים לי|השם שלי(?: הוא)?)\s+/;
const ROLE_PREFIX=/^אני\s+/;
function leadingMatch(rest,aliases,resolve){
  const hits=aliases.filter(a=>rest===a||rest.startsWith(a+' ')).sort((a,b)=>b.length-a.length);
  if(!hits.length)return null;
  const hit=hits[0];
  return {name:resolve(hit),observed:hit};
}
export function contentEvidence(text,id){
  // ציטוט מפורש בראש הפסקה אינו הזדהות של מי שמדבר עכשיו.
  if(/^\s*["'״׳“‘«]/.test(String(text)))return null;
  const normalized=words(text).join(' ');
  const prefix=normalized.match(NAME_PREFIX)||normalized.match(ROLE_PREFIX);
  if(!prefix)return null;
  const selfName=NAME_PREFIX.test(normalized);
  const rest=normalized.slice(prefix[0].length);
  const hit=leadingMatch(rest,selfName?id.aliases:id.roles,selfName?id.resolve:id.resolveRole);
  if(!hit)return null;
  return {source:'content',...hit,reason:selfName?'הזדהות מילולית מפורשת':'הצגת תפקיד בגוף ראשון',text:String(text).slice(0,160)};
}
