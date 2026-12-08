/* התאמה לזכר/נקבה: דוברת שאומרת "אני יודע", או דובר שאומר "אני יודעת".
   מחפש בגוף ראשון ("אני", "הייתי", עם מילה כמו "לא" או "ממש" באמצע) צורה של המין השני. */
import {GV} from './engine.js';
const TO_F=new Map(),TO_M=new Map();
GV.forEach(([m,f])=>{if(m!==f){TO_F.set(m,f);TO_M.set(f,m);}});
const RE=/(?<![א-ת])(?:אני|הייתי|אהיה)\s+(?:(?:לא|גם|רק|כבר|עדיין|באמת|ממש|מאוד|פשוט|עוד|די|קצת|ממש לא)\s+)?([א-ת]+)(?![א-ת])/g;
// מחזיר [{start,end,word,fix}] בתוך מחרוזת
export function genderHits(text,gender){
  const map=gender==='f'?TO_F:gender==='m'?TO_M:null;if(!map)return [];
  const out=[];
  for(const m of String(text).matchAll(RE)){
    const w=m[1];const fix=map.get(w);if(!fix)continue;
    const start=m.index+m[0].length-w.length;
    out.push({start,end:start+w.length,word:w,fix});
  }
  return out;
}
