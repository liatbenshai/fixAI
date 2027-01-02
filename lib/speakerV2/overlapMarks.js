// חפיפה ופענוח הם שני דברים נפרדים. סימון מפורש הוא רמז לבדיקה,
// לא עדות לכמות הדוברים, לזהותם או למילים שלא נשמעו.
const LABEL='(?:מדברים ביחד|מדברים יחד|דיבור חופף|דיבור בו[־ –-]?זמני|crosstalk|cross[ -]talk|overlapping(?: speech)?|speaking simultaneously)';
const UNCLEAR='לא ניתן לפענח(?: חד[־ –-]?משמעית)?(?: מה)? (?:ש?נאמר|את הדברים)';
const MARK=new RegExp('(?:\\(\\s*('+LABEL+')(?:\\s*[־–—-]\\s*('+UNCLEAR+'))?\\s*\\)|\\[\\s*('+LABEL+')(?:\\s*[־–—-]\\s*('+UNCLEAR+'))?\\s*\\])','gi');
// הפניות למיקום במקור. אין לנרמל את הטקסט לפני החיתוך, כדי לא להזיז מילים.
export function overlapTags(text){
  return Array.from(String(text||'').matchAll(MARK),hit=>({
    start:hit.index,end:hit.index+hit[0].length,text:hit[0],kind:hit[2]||hit[4]?'unclear':'marked'
  }));
}
export function overlapMark(text,whole=false){
  const raw=String(text||'').trim().replace(/[\u200e\u200f\u2066-\u2069]/g,'');
  let result=null;
  for(const hit of overlapTags(raw)){
    if(whole&&hit.text!==raw)continue;
    if(hit.kind==='unclear')return 'unclear';
    result='marked';
  }
  return result;
}
export const overlapOf=line=>line?.overlap||overlapMark(line?.text);
// שורת הערה ללא שם מטילה ספק בפסקאות הצמודות אליה, לא מוכיחה חפיפה בהן.
// האינדקסים של פסקאות הדוברים נשמרים בדיוק.
export function annotateOverlap(paras){
  const result=[];let pending=null,previous=null;
  for(const p of paras){
    if(p.speaker){
      const inline=overlapMark(p.text);
      const row={...p,overlap:inline||pending||null};
      result.push(row);previous=row;pending=null;continue;
    }
    const kind=overlapMark(p.text,true);
    if(!kind){if(p.text?.trim()){pending=null;previous=null;}continue;}
    const near='near-'+kind;
    if(previous&&!previous.overlap)previous.overlap=near;
    pending=near;
  }
  return result;
}
