// הערות תיאור חזותי (לסרטוני וידאו): פסקה בלי דובר, כמו תגית אירוע, שנכנסת לתמליל במקום שבו ההשמעה נמצאת.
// הנוסח נקבע בהגדרות: {טקסט} הוא מה שהוקלד, {זמן} הוא מיקום ההשמעה (hh:mm:ss).
export const DEFAULT_VISUAL={format:'[תיאור חזותי: {טקסט}]',pause:true};
export const visualOf=s=>({...DEFAULT_VISUAL,...((s&&s.visual)||{})});

const VIDEO_EXT=/\.(mp4|m4v|mov|webm|mkv|avi|wmv|mpg|mpeg|3gp)$/i;
// קובץ וידאו לפי סוג הקובץ, ואם הדפדפן לא נתן סוג, לפי הסיומת
export function isVideoFile(f){
  if(!f)return false;
  if(f.type)return f.type.startsWith('video/');
  return VIDEO_EXT.test(f.name||'');
}

function clock(t){
  t=Math.max(0,Math.floor(t||0));
  const h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;
  return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}
export function formatVisual(text,t,fmt){
  const f=(fmt&&fmt.includes('{טקסט}'))?fmt:DEFAULT_VISUAL.format;
  return f.replace(/\{טקסט\}/g,String(text).trim()).replace(/\{זמן\}/g,clock(t));
}
// times: זמן ההתחלה של כל פסקה (null כשאין). מחזיר את האינדקס שאחריו נכנסת ההערה,
// או -1 אם אין פסקה מתוזמנת לפני הרגע הזה (ואז הסמן או סוף התמליל מחליטים)
export function insertAfterIndex(times,now){
  let k=-1;
  for(let i=0;i<times.length;i++){if(times[i]!=null&&times[i]<=now)k=i;}
  return k;
}
