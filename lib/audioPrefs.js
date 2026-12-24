// הגדרות שמע שנשמרות עם ההקלטה (בס, גבוהים, חיזוק, האטה, מצב שיפור, עוצמה לפי דובר).
// נשמרות ב-work.meta.aud וחוזרות כשפותחים את העבודה. רק ערכים ששונים מהרגיל נשמרים.
import {clampGain} from './speakerGain.js';
export const EQ_MIN=-12,EQ_MAX=12;      // דציבלים
export const LVL_MIN=0.5,LVL_MAX=3;     // חיזוק כללי (מכפיל)
export const SLOW_MIN=0.3,SLOW_MAX=0.95,SLOW_DEFAULT=0.7;
const num=(v,lo,hi,d)=>{v=+v;return isFinite(v)?Math.max(lo,Math.min(hi,v)):d;};
export const clampEq=v=>Math.round(num(v,EQ_MIN,EQ_MAX,0));
export const clampLvl=v=>+num(v,LVL_MIN,LVL_MAX,1).toFixed(2);
export const clampSlow=v=>+num(v,SLOW_MIN,SLOW_MAX,SLOW_DEFAULT).toFixed(2);
// מהירות ההשמעה בפועל: בזמן האטה זמנית היא מהירות ההאטה, אחרת המהירות הרגילה
export const effectiveRate=P=>P&&P.slowOn?clampSlow(P.slowRate):(+(P&&P.rate)||1);

const MODES=['off','speech','clean'];
export const AUD_KEYS=['audioMode','bass','treble','lvl','slowRate','spGain'];
// מה נשמר עם ההקלטה, מתוך הגדרות הנגן. מחזיר null כשאין שום דבר מיוחד
export function packAud(P){
  if(!P)return null;
  const o={};
  if(MODES.includes(P.audioMode)&&P.audioMode!=='off')o.audioMode=P.audioMode;
  if(clampEq(P.bass))o.bass=clampEq(P.bass);
  if(clampEq(P.treble))o.treble=clampEq(P.treble);
  if(P.lvl!=null&&Math.abs(clampLvl(P.lvl)-1)>=0.01)o.lvl=clampLvl(P.lvl);
  if(P.slowRate!=null&&Math.abs(clampSlow(P.slowRate)-SLOW_DEFAULT)>=0.01)o.slowRate=clampSlow(P.slowRate);
  if(P.spGain&&typeof P.spGain==='object'){
    const g={};Object.keys(P.spGain).forEach(k=>{const v=clampGain(P.spGain[k]);if(Math.abs(v-1)>=0.01)g[k]=+v.toFixed(2);});
    if(Object.keys(g).length)o.spGain=g;
  }
  return Object.keys(o).length?o:null;
}
// הגדרות נגן מתוך מה שנשמר; שדות חסרים חוזרים לרגיל (כך שהקלטה אחת לא "גוררת" הגדרות מהקודמת)
export function unpackAud(a){
  a=a||{};
  return {audioMode:MODES.includes(a.audioMode)?a.audioMode:'off',boost:false,
    bass:clampEq(a.bass),treble:clampEq(a.treble),lvl:a.lvl!=null?clampLvl(a.lvl):1,
    slowRate:a.slowRate!=null?clampSlow(a.slowRate):SLOW_DEFAULT,slowOn:false,
    spGain:(a.spGain&&typeof a.spGain==='object')?a.spGain:{}};
}
export const sameAud=(x,y)=>JSON.stringify(x||null)===JSON.stringify(y||null);
