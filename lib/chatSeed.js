/* עבודת תמלול של צ'אט וואטסאפ: כל ההקלטות הקוליות של הצ'אט מחוברות לקובץ שמע אחד (lib/chatAudio.js),
   ובעבודה, לפני כל הקלטה, שורת סימון (tagline) ושורת דובר ריקה עם שם השולח. מתמללים מלמעלה למטה בלי לפתוח קובץ כל פעם.
   בייצוא, מה שנכתב בין סימון לסימון הוא התמליל של אותה הקלטה (בלי תלות בזמנים). פונקציות טהורות, כדי שאפשר לבדוק. */
import {escHtml} from './engineUtil.js';
import {fileKey} from './whatsappChat.js';

export const MARK_RE=/^\(הקלטה קולית (\d+) · /;
export const markText=n=>`(הקלטה קולית ${n.n} · ${n.sender} · ${n.date.split('-').reverse().join('.')} ${n.time} · ${n.file})`;

// notes: [{n,file,sender,date,time,start,dur}]. speakers: [{name,color}]
export function seedHtml(notes,speakers){
  const col=name=>{const s=speakers.find(x=>x.name===name);return s&&s.color?` style="color:${s.color}"`:'';};
  return notes.map(n=>{
    const t=Math.round(n.start*10)/10;
    return `<p class="tagline" data-t="${t}">${escHtml(markText(n))}</p>`
      +`<p data-t="${t}"><b class="sp" contenteditable="false"${col(n.sender)}>${escHtml(n.sender)}:</b> </p>`;
  }).join('');
}

// מתוך הפסקאות של עבודה (readParas): Map(fileKey -> {paras,dur}) לפי הסימונים. notes: meta.chat.notes
export function transcriptsFromParas(paras,notes){
  const byN=new Map(notes.map(n=>[n.n,n]));
  const out=new Map();let cur=null;
  for(const p of paras){
    const m=p.tag&&!p.speaker&&String(p.text).match(MARK_RE);
    if(m){cur=byN.get(+m[1])||null;if(cur)out.set(fileKey(cur.file),{paras:[],dur:cur.dur});continue;}
    if(cur&&p.text&&p.text.trim())out.get(fileKey(cur.file)).paras.push(p);
  }
  return out;
}
