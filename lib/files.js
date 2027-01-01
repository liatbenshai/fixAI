'use client';
import {ACADEMY_OPTIONS,SUGGESTIONS} from './academy/index.js';
import JSZip from 'jszip';

// קריאת קובץ טקסט או וורד לטקסט רגיל: פסקה בכל שורה, טאב נשמר
export async function readTextFile(file){
  if(/\.docx$/i.test(file.name)){
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    const xml=await zip.file('word/document.xml').async('string');
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const out=[];
    const body=doc.getElementsByTagNameNS(W,'body')[0];
    for(const p of body.getElementsByTagNameNS(W,'p')){
      let t='';
      const walk=n=>{
        for(const c of n.childNodes){
          if(c.namespaceURI!==W){continue;}
          if(c.localName==='t')t+=c.textContent;
          else if(c.localName==='tab')t+='\t';
          else if(c.localName==='br'||c.localName==='cr')t+=' ';
          else if(c.localName!=='rPr'&&c.localName!=='pPr'&&c.localName!=='del')walk(c);
        }
      };
      walk(p);
      out.push(t);
    }
    return out.join('\n');
  }
  return (await file.text()).replace(/^﻿/,'');
}

export function triggerDL(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

export const OPTIONS=[
  ['optTime','הסרת חותמות זמן','‎(0:00)‎, ‎(1:02:33)‎, ‎[00:15]‎ וכדומה'],
  ['optMerge','איחוד שורות רצופות של אותו דובר','כמה שורות רצופות של אותו דובר יהפכו לפסקה אחת'],
  ['optTags','תגיות של תוכנת התמלול','[crosstalk] ← שורה חדשה "(מדברים יחד- לא ניתן לפענח חד משמעית מה שנאמר)"  •  [inaudible] ← [לא ברור]  •  [laughter] ← (צוחק) או (צוחקת) לפי הדובר'],
  ['optStutter','תיקון גמגום (אות חוזרת)','מ-מ-מזהירות ← מ-, מ-, מזהירות'],
  ['optStutterKeep','השארת חלקי הגמגום בטקסט','מופעל: מ-, מ-, מזהירות. כבוי: מזהירות (החלקים הקטועים נמחקים, כמו שנהוג בנוסח נקי). קטיעה שאחריה מילה אחרת נשארת'],
  ['optCut','קטיעות, מקפים ושלוש נקודות','רו-- ← רו-,  •  "..." הופך לפסיק. בתוך סוגריים לא נוגעים'],
  ['optAh','פסיק סביב "אה"','אני אה חושבת ← אני, אה, חושבת (בעבודות שאינן ישיבה)'],
  ['optDropAh','מחיקת "אה" ו"אמ" בישיבות','בתיקייה מסוג ישיבות: אני, אה, חושבת ← אני חושבת. "אה?" כשאלה נשאר'],
  ['optSpoken','נכון? כאילו וואטסאפ','זה ככה. נכון? ← זה ככה, נכון?  •  אני כאילו הלכתי ← אני, כאילו, הלכתי  •  בוואטסאפ ← ב-WhatsApp'],
  ['optSpace','תיקוני רווחים ופיסוק','רווחים כפולים, רווח לפני פסיק, נקודתיים כפולות, פסיקים כפולים'],
  ...ACADEMY_OPTIONS,
  ...SUGGESTIONS.map(r=>[r.id,r.label,r.hint]),
  ['optDate','תאריכים','בחמישה עשר בספטמבר ← ב-15 בספטמבר (החודש נשאר במילה)  •  בראשון לשני עשרים ושש ← ב-01.02.26'],
  ['optNum','מספרים, שנים, אחוזים ושעות','עשרים ושלוש ← 23  •  עשרים אחוז ← 20%  •  בשעה שלוש וחצי ← בשעה 03:30  •  שש וחצי ← 06:30  •  רבע לשש ← 05:45 (בלי להכריע בוקר/ערב). עד 10 נשאר במילים'],
  ['optSmallNum','סימון ספרות עד 10','"5 ילדים" יסומן בצהוב, כי צריך לכתוב במילים'],
  ['optQuotes','מירכאות כפולות לגרש','ציטוט "כך אמר" ← \'כך אמר\'. ראשי תיבות לא נפגעים'],
  ['optEndPunct','סיום כל שורה בפיסוק תקין','נקודה, פסיק, סימן שאלה או -, (קטיעה)'],
  ['optKw','סימון מילים רגישות','לפי הרשימה בהגדרות. מסומנות באדום'],
  ['optForeign','זיהוי שיבושי שפה','אותיות זרות ומילים שמערבבות עברית ואנגלית ("מיtar")'],
  ['optLearn','החלת מה שהמערכת למדה','תיקון אוטומטי של טעויות מוכרות (ירוק) וסימון חשודים (סגול)']
];
