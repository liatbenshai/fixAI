// טביעות קול לקטעי דיבור קצרים: מעביר את הקטעים לשרת ב-Modal (אותו שרת של הפרדת הקולות) ומחזיר וקטורים.
// כתובת ואסימון במשתני הסביבה SEPARATE_URL ו-SEPARATE_TOKEN בלבד. הכתובת נגזרת מכתובת ההפרדה.
export const runtime='nodejs';
export const maxDuration=120;

const err=(m,s)=>Response.json({error:m},{status:s});
export async function POST(req){
  const url=process.env.SEPARATE_URL,tok=process.env.SEPARATE_TOKEN;
  if(!url||!tok)return err('שרת הקול לא מוגדר (SEPARATE_URL ו-SEPARATE_TOKEN בהגדרות של Vercel).',500);
  const body=await req.text();
  if(!body||body.length>4200000)return err('החבילה גדולה מדי',400);
  let r;
  try{r=await fetch(url.replace('-separator-run','-separator-embed'),{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/json'},body});}
  catch(e){return err('לא הצלחתי להגיע לשרת הקול',502);}
  if(!r.ok)return err('שרת הקול החזיר שגיאה ('+r.status+')',502);
  return new Response(r.body,{headers:{'content-type':'application/json'}});
}
