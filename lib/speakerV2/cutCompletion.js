import {terminalCut} from './cutFormat.js';
import {overlapOf} from './overlapMarks.js';
import {isProvisional} from './policy.js';
import {withinTurnWindow} from './turnEvidence.js';

const LIMIT={paragraphs:2,seconds:30};
const words=text=>String(text||'').match(/[^\s]+/g)||[];
function observedWords(text){
  // הערות ותוויות אינם מילים שנאמרו; מילים עם סימון קטיעה אינן ראיה מלאה.
  return words(String(text||'').replace(/\([^)]*\)|\[[^\]]*\]/g,' '))
    .slice(0,8).map(w=>w.replace(/^[,.?!:;"'״׳]+|[,?.!:;"'״׳]+$/g,'')).filter(w=>/^[א-ת]+$/.test(w));
}
// רמז ממילה מלאה בתחילת המשך הדברים של אותה תווית דובר לאחר התערבות.
// זו הצעה בלבד: לא מניחים שתווית לא מאומתת נכונה או שהמילה באמת נשמעה.
export function cutCompletion(lines,i,isWord=()=>null){
  const l=lines[i],middle=lines[i+1],resume=lines[i+2],cut=terminalCut(l?.text);
  if(!cut||cut.stem.length<3||!l?.speaker||isProvisional(l.speaker)||
     !overlapOf(l)||!middle?.speaker||middle.speaker===l.speaker||resume?.speaker!==l.speaker||
     l.chk||resume.chk||!withinTurnWindow(lines,i,i+2,LIMIT))return null;
  const candidates=[...new Set(observedWords(resume.text).filter(w=>w.startsWith(cut.stem)))];
  if(candidates.length!==1||isWord(candidates[0])===false)return null;
  const target=candidates[0],whole=target===cut.stem;
  if(!whole&&(target.length!==cut.stem.length+1||isWord(cut.stem)===true))return null;
  const before=Math.max(l.t,middle.t-6);
  return {i,kind:whole?'whole':'completion',from:cut.from,to:target+',',source:i+2,sourceTime:resume.t,sourceText:resume.text.slice(0,180),
    verified:l.ver===true&&resume.ver===true,clip:{a:before,b:Math.min(resume.t,middle.t+2)}};
}
export function sameCutSuggestion(a,b){
  return !!a&&!!b&&['i','kind','from','to','source','sourceTime','sourceText','verified'].every(k=>a[k]===b[k]);
}
