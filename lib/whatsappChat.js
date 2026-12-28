/* ייצוא צ'אט וואטסאפ מלא: קריאת קובץ הצ'אט, זיהוי הקלטות קוליות, התאמה לתמלולים לפי שם הקובץ,
   ובניית הפסקאות לייצוא (ההודעות הרגילות כמו שהן, ובמקום כל הקלטה התמליל שלה). בלי תלות בדפדפן, כדי שאפשר לבדוק. */

const INVIS=/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const clean=s=>String(s||'').replace(INVIS,'');

// שורת הודעה: "28.12.2026, 11:30 - שם: טקסט" (אנדרואיד) או "[28.12.2026, 11:30:15] שם: טקסט" (אייפון), גם עם AM/PM
const LINE_RE=/^\[?(\d{1,2})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp]\.?[Mm]\.?)?\]?\s*(?:[-–]\s*)?(.*)$/;

export const AUDIO_EXT=/\.(opus|ogg|oga|m4a|mp3|aac|wav|amr|3gp|3ga|mp4|waptt)$/i;
// קובץ מצורף בתוך הודעה: <מצורף: X>, <attached: X>, X (קובץ מצורף), X (file attached)
const ATT_RES=[/^<\s*(?:מצורף|attached)\s*:\s*(.+?)\s*>$/i,/^(.+?)\s*\((?:קובץ מצורף|file attached)\)$/i];
// הקלטה שנשמטה כשהצ'אט יוצא בלי מדיה (אייפון באנגלית)
const OMITTED_AUDIO=/^(?:audio omitted|<\s*(?:הקלטה|הודעה קולית|אודיו)[^>]*(?:הושמט|לא נכלל)[^>]*>)$/i;

export function attachmentOf(text){
  const t=clean(text).trim();
  for(const re of ATT_RES){const m=t.match(re);if(m)return m[1].trim();}
  return null;
}
// קובץ מצורף עם כיתוב: שורת הקובץ יכולה להיות בראש ההודעה או בסופה, והשאר הוא הכיתוב
export function splitAttachment(text){
  const lines=String(text||'').split('\n');
  for(let k=0;k<lines.length;k++){
    const f=attachmentOf(lines[k]);
    if(f)return {file:f,caption:lines.filter((_,j)=>j!==k).join('\n').trim()};
  }
  return {file:null,caption:String(text||'')};
}
export const isAudioName=n=>AUDIO_EXT.test(n||'');

const baseOf=n=>String(n||'').replace(/^.*[\\/]/,'').replace(/\.[^.]+$/,'');
// מפתח השוואה: PTT-20240101-WA0001 (גם עם קידומת 00000123- של אייפון), אחרת שם הקובץ בלי סיומת
export function fileKey(name){
  const b=baseOf(clean(name)).toLowerCase();
  const m=b.match(/(ptt|aud|audio)-\d{8}-wa\d+/);
  return m?m[0]:b.replace(/[\s_\-.]+/g,'');
}

const pad=n=>String(n).padStart(2,'0');
// תמלול ושחזור חותמת זמן: מחזיר {y,m,d,hh,mm,ss}
function stamp(m,dayFirst){
  let a=+m[1],b=+m[2],y=+m[3];if(y<100)y+=2000;
  let h=+m[4];const ap=m[7]&&m[7].toLowerCase().replace(/\./g,'');
  if(ap==='pm'&&h<12)h+=12;if(ap==='am'&&h===12)h=0;
  const d=dayFirst?a:b,mo=dayFirst?b:a;
  return {y,mo,d,h,mi:+m[5],s:m[6]?+m[6]:0};
}

// parseChat(text) -> {messages:[{i,date:'YYYY-MM-DD',time:'HH:MM',sender,text,system,file,audio,omittedAudio}],dayFirst}
export function parseChat(raw){
  const lines=String(raw||'').replace(/^\ufeff/,'').split(/\r?\n/);
  // סדר יום/חודש: אם יש מספר מעל 12 במקום הראשון זה יום ראשון; מעל 12 בשני - חודש ראשון. ברירת מחדל: יום ראשון
  let first12=false,second12=false;
  for(const l of lines){const m=clean(l).match(LINE_RE);if(!m)continue;if(+m[1]>12)first12=true;if(+m[2]>12)second12=true;}
  const dayFirst=!(second12&&!first12);
  const messages=[];
  for(const l of lines){
    const c=clean(l);const m=c.match(LINE_RE);
    if(m){
      const st=stamp(m,dayFirst);
      let rest=m[8];let sender='',text=rest,system=false;
      const k=rest.indexOf(': ');
      if(k>0&&k<=60)sender=rest.slice(0,k).trim(),text=rest.slice(k+2);
      else system=true;
      messages.push({date:`${st.y}-${pad(st.mo)}-${pad(st.d)}`,time:`${pad(st.h)}:${pad(st.mi)}`,sender,text,system});
    }else if(messages.length){
      // המשך של הודעה מרובת שורות
      messages[messages.length-1].text+='\n'+c;
    }
  }
  messages.forEach((m,i)=>{
    m.i=i;m.text=m.text.replace(/\s+$/,'');
    const sp=m.system?{file:null,caption:m.text}:splitAttachment(m.text);
    const f=sp.file;
    m.file=f;m.caption=f?sp.caption:'';
    m.audio=!!(f&&isAudioName(f));
    m.omittedAudio=!m.system&&!f&&OMITTED_AUDIO.test(clean(m.text).trim());
  });
  return {messages,dayFirst};
}

// הקלטות קוליות בצ'אט
export const voiceMessages=msgs=>msgs.filter(m=>m.audio||m.omittedAudio);

// התאמה לעבודות לפי שם קובץ ההקלטה (meta.audioName / fName). manual: {msgIndex: workId}
// works: [{id,name,meta}]. מחזיר Map(msgIndex -> workId)
export function matchWorks(msgs,works,manual={}){
  const byKey=new Map();
  for(const w of works){
    const m=w.meta||{};
    for(const n of [m.audioName,m.fName,w.name]){
      if(!n)continue;const k=fileKey(n);if(k&&!byKey.has(k))byKey.set(k,w.id);
    }
  }
  const out=new Map();
  for(const m of voiceMessages(msgs)){
    if(manual[m.i]!==undefined){if(manual[m.i])out.set(m.i,manual[m.i]);continue;}
    if(m.file&&byKey.has(fileKey(m.file)))out.set(m.i,byKey.get(fileKey(m.file)));
  }
  return out;
}

const DAYS=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
export function dayLabel(iso){
  const [y,m,d]=iso.split('-').map(Number);
  const wd=new Date(Date.UTC(y,m-1,d)).getUTCDay();
  return `יום ${DAYS[wd]}, ${pad(d)}.${pad(m)}.${y}`;
}
const dmy=iso=>{const [y,m,d]=iso.split('-');return `${d}.${m}.${y}`;};

export {dmy};
