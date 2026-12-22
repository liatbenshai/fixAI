// שליחת בקשה לשרת (קריאות ל-Claude) עם ניסיון חוזר. בקובץ של 6.5 שעות יש 60 קריאות ויותר ברצף,
// וקריאה אחת שנכשלה (עומס, ניתוק קצר) לא צריכה להפיל את כל הריצה ולאבד את מה שכבר נעשה.
const RETRY=new Set([429,502,503,504]);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export async function postJson(url,body,{tries=3,delays=[2000,6000]}={}){
  const payload=JSON.stringify(body);
  let last;
  for(let a=0;a<tries;a++){
    try{
      const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:payload});
      let j={};try{j=await res.json();}catch(e){}
      if(res.ok)return j;
      last=new Error(j.error||('שגיאה בשרת ('+res.status+')'));
      if(!RETRY.has(res.status))throw Object.assign(last,{final:true});
    }catch(e){
      if(e&&e.final)throw e;
      last=e instanceof TypeError?new Error('אין חיבור לשרת. כדאי לבדוק את האינטרנט.'):e;   // ניתוק רשת: מנסים שוב
    }
    if(a<tries-1)await wait(delays[Math.min(a,delays.length-1)]);
  }
  throw last;
}
