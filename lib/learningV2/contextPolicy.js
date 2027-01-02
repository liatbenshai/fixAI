// החלטת ביצוע שמרנית לתמלול מילולי: מילון אינו הוכחה לטעות, ומונה מופעים אינו מונה עבודות.
import {independentWorks} from './distinctWorks.js';
export function wordKnowledge(text,isWord){
  if(!isWord)return null;
  const states=String(text).split(/\s+/).filter(Boolean).map(isWord);
  return states.some(x=>x===false)?false:states.length&&states.every(x=>x===true)?true:null;
}
const specificity=k=>(k.startsWith('c:')?100:0)+k.slice(2).split(/[ |]+/).filter(Boolean).length;
const explicitRank={off:3,flag:2,always:1};
export function contextDecision({r,general,hits,knowledge,th,okElsewhere=false}){
  if(r.mode==='off')return null;
  const taught=hits.filter(h=>explicitRank[h.c.mode]).sort((a,b)=>specificity(b.key)-specificity(a.key)||explicitRank[b.c.mode]-explicitRank[a.c.mode])[0];
  if(taught)return taught.c.mode==='off'?null:{action:taught.c.mode==='always'?'auto':'flag',ctx:taught.key,explicit:true};
  if(r.mode==='always')return {action:'auto',ctx:'',explicit:true};
  const matched=[...hits].filter(h=>h.ev>=2).sort((a,b)=>specificity(b.key)-specificity(a.key)||b.ev-a.ev);
  // הקשר עם ראיות שליליות גובר על ביטחון כללי; כשיש סתירה, לא מתקנים אוטומטית.
  const h=matched[0];
  if(h&&h.action==='off')return null;
  const contradiction=matched.some(x=>(x.c.kept||0)>0||(x.c.other||0)>0);
  let action=h?h.action:general;
  if(action==='off'||action==='ctx')return null;
  if(r.mode==='flag')action='flag';
  else if(knowledge!==false){
    // גם עם/אם: מסמנים רק אם יש לפחות שני תיקונים בהקשר, ולא מחליפים מילה תקינה בלי אישור מפורש.
    if(!h||(h.c.fixed||0)<2)return null;
    action='flag';
  }
  if(action==='auto'&&(independentWorks(r,th)<2||contradiction||okElsewhere&&!h||(r.kept||0)>0&&!h))action='flag';
  // מילה תקינה בהקשר לא מסומן על סמך כלל כללי, אלא אם המשתמשת בחרה במפורש "רק לסמן".
  return {action,ctx:h?.key||'',explicit:r.mode==='flag'};
}
export function chooseContextCandidate(candidates){
  if(!candidates.length)return null;
  const sorted=[...candidates].sort((a,b)=>Number(b.explicit)-Number(a.explicit)||b.score-a.score);
  const first=sorted[0];
  const rivals=sorted.filter(x=>x.right!==first.right&&(!first.explicit||x.explicit));
  return rivals.length?{...first,action:'flag'}:first;
}
