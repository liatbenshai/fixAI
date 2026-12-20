/* רווחי שורה בישיבות: סעיף (כותרת 1) עם שורת רווח מעליו, החלטה (כותרת 2) עם שורת רווח מעליה ומתחתיה.
   מוסיפים פסקה ריקה {blank:true} רק איפה שאין כבר רווח, כך שרווח לא מוכפל (החלטה אחרי סעיף, סעיף אחרי החלטה, שורה ריקה שכבר קיימת).
   בתחילת הגוף ובסופו לא מוסיפים. */
const isBlank=p=>!!p&&(p.blank||(!p.speaker&&!p.h&&!p.tag&&!String(p.text||'').trim()));
export function addMeetingGaps(paras){
  const out=[];
  paras.forEach(p=>{
    const prev=out[out.length-1];
    if(prev&&!isBlank(prev)&&!isBlank(p)&&(p.h===1||p.h===2||prev.h===2))out.push({blank:true,text:'',speaker:null});
    out.push(p);
  });
  return out;
}
