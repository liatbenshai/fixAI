// תחיליות: תיקון של מילה בסיסית חל גם על הצורות שלה עם תחילית (ו, ש, כ/ל/ב/מ, ה ושילובים).
// מתאימים רק על גבולות מילה, ובסדר התחיליות של העברית, כדי לא לשנות מילים אחרות.
import {isWord,rankOf,inDict} from './hebDict.js';

// סדר: ו, ואז ש (או כש), ואז כ/ל/ב/מ, ואז ה
export const PFX_SRC='ו?(?:כש|ש)?[כלבמ]?ה?';
const PFX_FULL=new RegExp('^'+PFX_SRC+'$');
export const isPrefix=p=>PFX_FULL.test(p);

// האם מותר להוסיף את התחילית למילה הבסיסית. מילה קצרה (עד 3 אותיות) שהצורה עם התחילית היא מילה אחרת
// במילון (ים ← מים) לא מקבלת תחילית.
export function prefixOk(pfx,base,dictIsWord=inDict){
  if(!pfx||pfx==='ו')return true;
  const b=String(base).split(' ')[0];
  if(b.replace(/[^א-ת]/g,'').length>=4)return true;
  return dictIsWord(pfx+b)!==true;   // רק התאמה מדויקת במילון: מים היא מילה, אבל ושבים לא נחשבת
}

// כל הפיצולים האפשריים של מילה לתחילית ובסיס (מהארוך לקצר)
export function splitsOf(tok){
  const out=[];
  for(let k=Math.min(4,tok.length-1);k>=1;k--){
    const p=tok.slice(0,k);
    if(isPrefix(p)&&tok.length-k>=2)out.push([p,tok.slice(k)]);
  }
  return out;
}

// מנרמל כלל לצורת הבסיס: "בירייה רחבה" ← "ביריעה רחבה" הופך ל"ירייה רחבה" ← "יריעה רחבה".
// מנרמל רק כששתי המילים הראשונות פותחות באותה תחילית, והשאר מילים של ממש (לפי המילון),
// ובלי לפרק מילה שהאות הראשונה שלה היא חלק ממנה (מקום ← מקומות). בלי מילון טעון: לא נוגעים.
export function normRule(wrong,right){
  const none={wrong,right,prefix:''};
  const w=String(wrong||'').trim().split(/\s+/),r=String(right||'').trim().split(/\s+/);
  if(!w[0]||!r[0]||isWord('א')===null)return none;
  const w0=w[0],r0=r[0];
  for(const [p,rem] of splitsOf(w0)){
    if(!r0.startsWith(p))continue;
    const remR=r0.slice(p.length);
    if(!isPrefix(p)||rem.length<3||remR.length<3)continue;
    if(isWord(remR)!==true)continue;
    const full=rankOf(w0),part=rankOf(rem);
    if(part<0&&full>=0)continue;                 // הבסיס אינו מילה, אבל המילה השלמה כן: לא מפרקים
    if(part>=0&&full>=0&&full<part)continue;     // המילה השלמה שכיחה יותר (מקום ← קום): האות היא חלק ממנה
    return {wrong:[rem,...w.slice(1)].join(' '),right:[remR,...r.slice(1)].join(' '),prefix:p};
  }
  return none;
}

// הטקסטים להחזרה/החלפה של סימון: אם המילה בתמליל באה עם תחילית (בירייה), התחילית נשמרת
export function markTexts(txt,wrong,right,auto){
  const nr=normRule(wrong,right),t=String(txt||'').trim(),base=auto?nr.right:nr.wrong;
  const k=t.length-base.length;
  const pfx=k>0&&t.endsWith(base)&&isPrefix(t.slice(0,k))?t.slice(0,k):'';
  return {wrong:pfx+nr.wrong,right:pfx+(pfx&&/^[A-Za-z]/.test(nr.right)?'-':'')+nr.right,pfx};
}

// כלל קבוע ("תמיד"): בכלל של מילה שלמה, התיקון חל גם על המילה עם תחילית, והתחילית נשמרת.
// מחזיר {re, sub(match,pre,pfx,mk)} כש-mk הוא פונקציה שעוטפת את הטקסט החדש בסימון; sub מחזיר null כשלא מחליפים.
const BOUND_L='(^|[\\s,.:;!?"\'()\\[\\]])',BOUND_R='(?=$|[\\s,.:;!?"\'()\\[\\]])';
export function manualMatcher(find,replace,word,esc){
  if(!word)return {re:new RegExp('()()'+esc(find),'g'),sub:(m,pre,pfx,mk)=>mk(replace)};
  const nr=normRule(find,replace);
  const re=new RegExp(BOUND_L+'('+PFX_SRC+')'+esc(nr.wrong)+BOUND_R,'g');
  return {re,sub:(m,pre,pfx,mk)=>{
    if(pfx&&!prefixOk(pfx,nr.wrong))return null;
    return (pre||'')+mk(pfx+(pfx&&/^[A-Za-z]/.test(nr.right)?'-':'')+nr.right);
  }};
}
