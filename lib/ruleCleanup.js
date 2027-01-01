// ניקוי אוטומטי של הזיכרון: תיקון חד-פעמי שלא חזר חודש לא פועל ולא יפעל, ורק מנפח את הרשימה.
// נמחקים רק כללים שנלמדו (לא ידניים), לא פועלים, שתוקנו פעם אחת לכל היותר ולא עודכנו ב-DAYS ימים.
import {ruleAction,spellLike} from './learn.js';

export const DAYS=30,MAX_PER_RUN=5000;
export function staleInert(rules,th,now=Date.now(),days=DAYS){
  const cutoff=now-days*86400000;
  const out=[];
  for(const r of rules||[]){
    if(r.source==='manual'||!r.id)continue;
    if((r.fixed||0)>1)continue;
    if(Object.keys(r.contexts||{}).length&&Object.values(r.contexts).some(c=>c&&(c.mode==='always'||(c.fixed||0)>=2)))continue;
    if(ruleAction(r,th)!=='off')continue;
    const t=Date.parse(r.updated_at||r.created_at||'');
    if(!t||t>cutoff)continue;
    out.push(r);
    if(out.length>=MAX_PER_RUN)break;
  }
  return out;
}

// כללים שנלמדו ואינם תיקון כתיב ולא מבוססי הקשר, שתוקנו עד פעמיים: ניסוח מחדש וחילופי מילים שלא יחזרו.
// לא נוגעים: ידניים, "תמיד", תיקוני כתיב, כללים עם הקשר מוכח, וכללים שתוקנו 3 פעמים ומעלה.
export function noiseRules(rules){
  return (rules||[]).filter(r=>{
    if(!r.id||r.source==='manual'||r.mode==='always')return false;
    if((r.fixed||0)>2)return false;
    if(spellLike(r.wrong,r.right)||/\d/.test(r.wrong+r.right))return false;
    if(r.source==='context')return false;
    const cx=Object.values(r.contexts||{});
    if(cx.some(c=>c&&(c.mode==='always'||(c.fixed||0)>=2)))return false;
    return true;
  });
}
