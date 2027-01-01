// היגיון של תורות דיבור, אחרי הזיהוי: לא מנחש שמות, רק מסמן (צהוב) או, בשיחה של שני אנשים בלבד, מציע את האדם השני.
// 1. פסקה קצרה (עד 3 מילים) בין שתי פסקאות של אותו אדם: בדרך כלל תגובה של מישהו אחר (דו-שיח של שורות קצרות).
// 2. פסקה שמסתיימת בהעברת רשות דיבור ("בבקשה", "מה דעתך", "רוצה להוסיף") והפסקה שאחריה משויכת לאותו אדם: הדובר הבא הוא אחר. בשאלה רגילה רק מסמנים (שאלה יכולה להיות רטורית).
// result[i]={p,sure,why,...} או null. פסקה מאומתת, ידנית, או לפי דף המקליט לא משתנה. מחזיר {short, handoff}
const wordsOf=l=>String((l&&l.content)||'').split(/\s+/).filter(Boolean).length;
export const SHORT_WORDS=3;
const HANDOFF=/(?:בבקשה|מה דעתך|מה דעתכם|מה דעתה|תרצה להוסיף|תרצי להוסיף|רוצה להוסיף|רוצה להגיב|רוצים להוסיף|יש לך מה להוסיף|יש לכם מה להוסיף|נעבור ל\S+|בוא תגיד|בואי תגידי|מה את אומרת|מה אתה אומר|האם יש הערות|מי בעד)[\s.?!"']*$/;
const locked=r=>!r||r.mine||r.ver||r.sheet;
export function applyTurnLogic(lines,result,nPeople){
  const out={short:0,handoff:0};
  const other=p=>nPeople===2&&p>=0?1-p:-1;
  const mark=(i,why,noSwitch)=>{
    const r=result[i];
    const o=noSwitch?-1:other(r.p);
    if(o>=0)result[i]={...r,p:o,sure:false,why,turnLogic:true};
    else result[i]={...r,sure:false,why:r.why?why+'. '+r.why:why,turnLogic:true};
  };
  // 1. פסקה קצרה בין שני צדדים של אותו אדם
  for(let i=1;i<lines.length-1;i++){
    const a=result[i-1],b=result[i],c=result[i+1];
    if(!a||!b||!c||a.p<0||b.p<0||locked(b))continue;
    if(a.p!==c.p||b.p!==a.p||wordsOf(lines[i])>SHORT_WORDS)continue;
    mark(i,'פסקה קצרה בין שתי פסקאות של אותו אדם: כנראה דובר אחר');out.short++;
  }
  // 2. העברת רשות דיבור
  for(let i=0;i<lines.length-1;i++){
    const a=result[i],b=result[i+1];
    if(!a||!b||a.p<0||b.p<0||locked(b)||b.turnLogic||a.p!==b.p)continue;
    const text=String(lines[i].content||'').trim();
    const hand=HANDOFF.test(text);
    if(!(hand||/\?["'”]?$/.test(text)))continue;
    mark(i+1,hand?'הפסקה שלפניה מעבירה את רשות הדיבור, ולכן כנראה דובר אחר':'הפסקה שלפניה היא שאלה, ולכן כנראה דובר אחר',!hand);out.handoff++;
  }
  return out;
}
