/* תאריכים: עברי (כ״ז בכסלו תשפ״ז) ולועזי (07.12.2026), מתוך תאריך שהוקלד בכל צורה נפוצה */
const ONES=['','א','ב','ג','ד','ה','ו','ז','ח','ט'],TENS=['','י','כ','ל','מ','נ','ס','ע','פ','צ'],HUND=['','ק','ר','ש','ת','תק','תר','תש','תת','תתק'];
export function gematria(n){
  let s=HUND[Math.floor(n/100)%10]+TENS[Math.floor(n/10)%10]+ONES[n%10];
  s=s.replace(/יה$/,'טו').replace(/יו$/,'טז');
  return s.length>1?s.slice(0,-1)+'״'+s.slice(-1):s+'׳';
}
// "7.12.2026", "07/12/26", "2026-12-07" (מתיבת תאריך), "7.12" (השנה הנוכחית)
export function parseDate(s){
  s=String(s||'').trim();if(!s)return null;
  let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if(m)return mk(+m[1],+m[2],+m[3]);
  m=s.match(/^(\d{1,2})[./\-](\d{1,2})(?:[./\-](\d{2,4}))?$/);
  if(m){let y=m[3]?+m[3]:new Date().getFullYear();if(y<100)y+=2000;return mk(y,+m[2],+m[1]);}
  return null;
}
function mk(y,mo,d){const x=new Date(y,mo-1,d);return x.getMonth()===mo-1&&x.getDate()===d?x:null;}
export function hebDate(d){
  if(!d)return '';
  const parts=new Intl.DateTimeFormat('he-u-ca-hebrew',{day:'numeric',month:'long',year:'numeric'}).formatToParts(d);
  const g=t=>(parts.find(p=>p.type===t)||{}).value||'';
  const day=parseInt(g('day'),10),year=parseInt(g('year'),10);
  if(!day||!year)return '';
  return gematria(day)+' ב'+g('month')+' '+gematria(year%1000);
}
export const gregDate=d=>d?String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear():'';
export const isoDate=d=>d?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'):'';
