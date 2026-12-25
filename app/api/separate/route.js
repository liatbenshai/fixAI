// הפרדת דיבור חופף בקטע קצר: מעביר את הקטע (PCM גולמי) לשרת ההפרדה ב-Modal ומחזיר את הזרמים.
// כתובת ואסימון נשמרים במשתני הסביבה SEPARATE_URL ו-SEPARATE_TOKEN בלבד, ולא יוצאים לדפדפן.
export const runtime='nodejs';
export const maxDuration=300;

const err=(m,s)=>Response.json({error:m},{status:s});
// בדיקה בלבד: האם השרת מוגדר (הדפדפן משתמש בזה כדי לבחור בין שרת למודל המקומי)
// ?warm=1 מעיר את השרת מראש (הפעלה קרה לוקחת זמן), כדי שההפרדה עצמה לא תפוג.
export async function GET(req){
  const url=process.env.SEPARATE_URL,on=!!(url&&process.env.SEPARATE_TOKEN);
  if(on&&new URL(req.url).searchParams.get('warm')){
    try{await fetch(url.replace('-separator-run','-separator-warm'),{signal:AbortSignal.timeout(8000)});}catch(e){}
  }
  return Response.json({on});
}
export async function POST(req){
  const url=process.env.SEPARATE_URL,tok=process.env.SEPARATE_TOKEN;
  if(!url||!tok)return err('שרת ההפרדה לא מוגדר (SEPARATE_URL ו-SEPARATE_TOKEN בהגדרות של Vercel).',500);
  const buf=Buffer.from(await req.arrayBuffer());
  if(buf.length<32000||buf.length>16000*2*30)return err('הקטע חייב להיות בין שנייה ל-30 שניות',400);
  let r;
  try{r=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/octet-stream'},body:buf});}
  catch(e){return err('לא הצלחתי להגיע לשרת ההפרדה',502);}
  if(!r.ok)return err('שרת ההפרדה החזיר שגיאה ('+r.status+')',502);
  return new Response(r.body,{headers:{'content-type':'application/json'}});
}
