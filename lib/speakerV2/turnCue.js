import {words} from './identity.js';

// מחוות לשוניות קצרות ומפורשות בלבד. לא מפרשים ציטוטים או משפטים ארוכים.
function nameAt(rest,id,to=false){
  const choices=[rest,...(to&&rest.startsWith('ל')?[rest.slice(1).trim()]:[])];
  for(const value of choices){
    const hit=id.aliases.find(a=>value===a||value.startsWith(a+' '));
    if(hit)return {observed:hit,name:id.resolve(hit),tail:value.slice(hit.length).trim()};
  }
  return null;
}
function afterName(rest,id,suffix){
  const hit=nameAt(rest,id);return hit&&suffix.test(hit.tail)?hit:null;
}
const INVITE=/^(?:רשות הדיבור(?: עכשיו| כעת)?|(?:אני )?(?:מעביר|מעבירה|נותן|נותנת) את רשות הדיבור|(?:אני )?נותן רשות דיבור|(?:אני )?נותנת רשות דיבור)\s+/;
function invitation(rest,id){
  const p=rest.match(INVITE);
  if(p){
    const target=rest.slice(p[0].length);
    // חייבת להיות מילת היחס ל-, לא רק אזכור שם.
    if(!target.startsWith('ל')||id.aliases.includes(target))return null;
    const hit=nameAt(target.slice(1).trim(),id);
    if(hit&&!hit.tail)return hit;
  }
  if(rest.startsWith('בבקשה ')){
    const hit=nameAt(rest.slice(6).trim(),id);if(hit&&!hit.tail)return hit;
  }
  return afterName(rest,id,/^בבקשה$/);
}
export function turnCue(text,id){
  const raw=String(text||'').trim();
  if(!raw||/^["'״׳“‘«(]/.test(raw))return null;
  const tokens=words(raw),normalized=tokens.join(' ');
  if(tokens.length>20||!/(?:^| )(?:תודה|בבקשה|רשות הדיבור)(?: |$)/.test(normalized))return null;
  let thanks=null,rest=normalized;
  const prefix=rest.match(/^תודה(?: רבה)?\s+/);
  if(prefix){
    thanks=nameAt(rest.slice(prefix[0].length),id,true);
    if(!thanks)return null;
    rest=thanks.tail;
  }else{
    const hit=nameAt(rest,id);
    if(hit&&/^תודה(?: רבה)?(?: |$)/.test(hit.tail)){
      thanks=hit;rest=hit.tail.replace(/^תודה(?: רבה)?(?: |$)/,'').trim();
    }
  }
  const invite=rest?invitation(rest,id):null;
  if(rest&&!invite)return null;
  if(!thanks&&!invite)return null;
  return {thanks:thanks&&{name:thanks.name,observed:thanks.observed},
    invite:invite&&{name:invite.name,observed:invite.observed},text:raw.slice(0,160)};
}
