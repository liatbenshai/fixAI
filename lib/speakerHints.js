// רמזים לזיהוי דוברים מעבר לשמות: תפקיד או קשר (אבא, יו"ר, השופט), סדר הדיבור, וסוג השיחה
import {descHead} from './convTemplates.js';
// משמש את assignKnown (lib/speakers.js) ואת מסך העבודה החדשה

// סוגי שיחה מוכנים לבחירה (אפשר לכתוב גם משהו אחר)
export const CONV_TYPES=['ישיבת מועצה','ישיבת דירקטוריון','ישיבת ועדה','דיון בבית דין משמעתי','דיון בבית משפט','שימוע','חקירה',
  'גישור','שיחה בין בני זוג שמתגרשים','שיחה בין הורה לילד','שיחה משפחתית','ראיון','ראיון עבודה','שיחת טלפון','פגישת ייעוץ','הרצאה'];

// תפקידים וקשרים נפוצים, להצעה בשדה
export const ROLE_SUGGEST=['יו"ר','ראש העיר','חבר מועצה','מזכיר','מזכירה','שופט','שופטת','אב בית הדין','חבר מותב','תובע','תובעת','נקבל','נקבלת','סנגור','עד','עדה',
  'עורך דין','עורכת דין','מראיין','מראיינת','מרואיין','מרואיינת','מגשר','מגשרת','אבא','אמא','הבן','הבת','הבעל','האישה','סבא','סבתא','אח','אחות','לקוח','לקוחה','נציג','נציגה'];

const M_ROLE=/^(?:ה?אבא|ה?אב|ה?בעל|ה?בן|ה?סבא|ה?אח|ה?נכד|ה?דוד|מר|ה?גרוש|ה?מראיין|ה?מרואיין|ה?מגשר|ה?שופט|ה?תובע|ה?נקבל|ה?עד|ה?סנגור|עורך|ה?מזכיר|ה?נציג|ה?לקוח|ה?מנהל|ה?רופא|ה?מטפל|ה?יועץ|ה?חוקר|ה?נחקר|ה?מורה|ה?תלמיד|ה?ילד)$/;
const F_ROLE=/^(?:ה?אמא|ה?אם|ה?אישה|ה?אשה|ה?בת|ה?סבתא|ה?אחות|ה?נכדה|ה?דודה|גב'|ה?גרושה|ה?מראיינת|ה?מרואיינת|ה?מגשרת|ה?שופטת|ה?תובעת|ה?נקבלת|ה?עדה|ה?סנגורית|עורכת|ה?מזכירה|ה?נציגה|ה?לקוחה|ה?מנהלת|ה?רופאה|ה?מטפלת|ה?יועצת|ה?חוקרת|ה?נחקרת|ה?מורה|ה?תלמידה|ה?ילדה)$/;
// המין לפי התפקיד או הקשר שנכתב ("אבא" -> גבר, "הבת" -> אישה). '' כשלא ברור
export function genderOfRole(role){
  const w=String(role||'').trim().split(/[\s,]+/)[0]||'';
  if(!w)return '';
  if(F_ROLE.test(w)&&!M_ROLE.test(w))return 'f';
  if(M_ROLE.test(w)&&!F_ROLE.test(w))return 'm';
  return '';
}

// פניות בטקסט שמכוונות לבעל תפקיד. role: איזה תפקיד מתאים לפנייה
const CUES=[
  {re:/(?:אדוני|גבירתי|גברתי|כבוד)\s+ה?יו["״]?ר|(?:^|[\s,])ה?יו["״]?ר\s*[,?]/, role:/יו["״]?ר|ראש ה(?:עיר|מועצה|ישיבה)|מנחה/, why:'פנייה ליו"ר'},
  {re:/אדוני ראש העיר|ראש העיר\s*[,?]/, role:/ראש העיר/, why:'פנייה לראש העיר'},
  {re:/כבוד ה?(?:שופט|שופטת|דיין|בית הדין|בית המשפט|אב בית הדין)|כבודו|כבודה|אדוני השופט|גבירתי השופטת/, role:/שופט|דיין|מותב|אב בית הדין|בית הדין/, why:'פנייה לשופט'},
  {re:/(?:^|[\s,])אבא\s*[,?!.]|(?:^|[\s,])אבא$|^אבא\s/, role:/(?:^|\s)ה?(?:אבא|אב)(?:\s|,|$)/, why:'פנייה "אבא"'},
  {re:/(?:^|[\s,])אמא\s*[,?!.]|(?:^|[\s,])אמא$|^אמא\s/, role:/(?:^|\s)ה?(?:אמא|אם)(?:\s|,|$)/, why:'פנייה "אמא"'},
  {re:/(?:^|[\s,])סבא\s*[,?!.]|^סבא\s/, role:/סבא/, why:'פנייה "סבא"'},
  {re:/(?:^|[\s,])סבתא\s*[,?!.]|^סבתא\s/, role:/סבתא/, why:'פנייה "סבתא"'},
  {re:/אדוני העד|גבירתי העדה|(?:^|[\s,])העד\s*[,?]/, role:/(?:^|\s)ה?עד(?:ה)?(?:\s|,|$)/, why:'פנייה לעד'},
  {re:/(?:חברי|חברתי) (?:התובע|התובעת)|(?:^|[\s,])התובע(?:ת)?\s*[,?]/, role:/תובע/, why:'פנייה לתובע'},
  {re:/(?:חברי|חברתי) ה?סנגור|(?:^|[\s,])הסנגור(?:ית)?\s*[,?]/, role:/סנגור/, why:'פנייה לסנגור'},
];
const strip=s=>String(s||'').replace(/[⁦⁨⁩‎‏]/g,'');
const roleText=c=>[c.role,c.full,descHead(c.desc)].filter(Boolean).join(' ');

/* קולות לפי פניות לבעלי תפקיד. lines: השורות עם speaker. names: רשימת הלקוח.
   מחזיר {[speaker]: {[index ברשימה]: {score, why}}} */
export function roleVotes(lines,names){
  const out={};
  const sl=lines.filter(l=>l.speaker);
  const add=(sp,ci,s,why)=>{if(!sp)return;const o=out[sp]||(out[sp]={});const v=o[ci]||(o[ci]={score:0,why});v.score+=s;};
  sl.forEach((l,i)=>{
    const txt=strip(l.content);
    let next=null;for(let j=i+1;j<sl.length;j++)if(sl[j].speaker!==l.speaker){next=sl[j].speaker;break;}
    let prev=null;for(let j=i-1;j>=0;j--)if(sl[j].speaker!==l.speaker){prev=sl[j].speaker;break;}
    const target=next||prev;
    CUES.forEach(cue=>{
      if(!cue.re.test(txt))return;
      const hit=names.map((c,ci)=>cue.role.test(roleText(c))?ci:-1).filter(ci=>ci>=0);
      if(hit.length!==1)return;   // רק כשיש בעל תפקיד אחד כזה
      const snip='"'+txt.trim().slice(0,40)+'"';
      add(target,hit[0],1.5,cue.why+': '+snip);
      add(l.speaker,hit[0],-1,'');   // מי שפונה ליו"ר הוא בדרך כלל לא היו"ר
    });
  });
  return out;
}

// מספר הסדר שסומן לכל אחד ("מדבר ראשון" = 1). מחזיר מפה: מקום בסדר -> index ברשימה
export function orderMap(names){
  const m={};
  names.forEach((c,ci)=>{const n=parseInt(c.order,10);if(n>0&&m[n]==null)m[n]=ci;});
  return m;
}
export const ORDINAL=['','ראשון','שני','שלישי','רביעי','חמישי','שישי','שביעי','שמיני','תשיעי','עשירי'];
export const ORDINAL_F=['','ראשונה','שנייה','שלישית','רביעית','חמישית','שישית','שביעית','שמינית','תשיעית','עשירית'];
export const ordWord=(n,g)=>(g==='f'?ORDINAL_F:ORDINAL)[n]||String(n);

/* ---------- פנייה בשם ישיר: "מעיין, מה דעתך", "תודה, רויטל" ----------
   הדובר שפנו אליו הוא בדרך כלל זה שמדבר אחרי הפונה (ב"תודה" - זה שדיבר לפניו).
   אין כאן ניחוש לפי סגנון או לשון זכר/נקבה: רק שם שמופיע בפנייה ישירה, והוא ברשימה שלך.
   מחזיר {[speaker]: {[index ברשימה]: {score, hits, why}}} */
const PUNCT='[,.:;!?]';
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const GREET='(?:תודה רבה|תודה לך|תודה ל|תודה|שלום|היי|הי|בוקר טוב|ערב טוב|בבקשה|סליחה|רגע אחד|רגע|כן|אוקיי|אוקי|טוב|נו|ו?אז|ובכן|שנייה|שניה|ו?עכשיו)';
// תארים לפני שם ברשימה ("גב' שלומית חזות"): הם לא חלק מהשם שפונים אליו
const TITLE_RE=/^(?:מר|גב['׳]?|גברת|הגברת|עו["״]ד|עורך|עורכת|הדין|ד["״]ר|דוקטור|פרופ['׳]?|פרופסור|רו["״]ח|כבוד|השופט|השופטת|הרב|הרבנית|מהנדס|מהנדסת|אדר['׳]?|אינג['׳]?)$/;
// פנייה בתואר ושם משפחה: "גברת חזות", "עו"ד בן-שי"
const ADDR_TITLES='(?:גברת|גב[\'׳]|הגברת|מר|אדון|עו["״]ד|עורך הדין|עורכת הדין|ד["״]ר|דוקטור|פרופ[\'׳]|פרופסור|רו["״]ח)';
const nameParts=full=>{
  const tk=String(full||'').split(',')[0].trim().split(/\s+/).filter(Boolean);
  while(tk.length>1&&TITLE_RE.test(tk[0]))tk.shift();
  return tk;
};
const SELFI='(?:שמי|קוראים לי|כאן|מדבר(?:ת)?(?: כאן)?|השם שלי(?: הוא| זה)?)';
const FLOOR='(?:רשות הדיבור\\s+(?:ל|אל)[-־]?|נעבור\\s+(?:(?:עכשיו|כעת|אז|גם)\\s+)?(?:ל|אל)[-־]?|עוברים\\s+(?:(?:עכשיו|כעת|אז)\\s+)?(?:ל|אל)[-־]?|נשמע\\s+את|מבקש(?:ת)?\\s+מ[-־]?|מעביר(?:ה)?\\s+(?:את\\s+)?(?:ה)?(?:דיבור|מילה)\\s+(?:ל|אל)[-־]?|פונה\\s+(?:ל|אל)[-־]?|שאלה\\s+(?:ל|אל)[-־]?)';
export function addressVotes(lines,names){
  const out={};
  const parts=names.map(c=>nameParts(c.name));
  const firsts=parts.map(t=>t.length>1?t[0]:'');
  const lasts=parts.map(t=>t.length>1?t.slice(1).join(' '):'');
  // שם פרטי (או משפחה) שמופיע אצל שניים ברשימה לא מזהה אף אחד מהם, אלא אם נאמר בשם מלא
  const cnt={},lcnt={};
  firsts.forEach(f=>{if(f)cnt[f]=(cnt[f]||0)+1;});lasts.forEach(f=>{if(f)lcnt[f]=(lcnt[f]||0)+1;});
  const forms=names.map((c,ci)=>{
    const full=parts[ci].join(' ');const f=firsts[ci];
    const alts=[full];if(f&&f.length>=2&&cnt[f]===1&&f!==full)alts.push(f);
    const out=alts.filter(a=>a.length>=2).map(a=>esc(a).replace(/\s+/g,'\\s+'));
    const l=lasts[ci];
    if(l&&l.length>=3&&!/\s/.test(l)&&lcnt[l]===1)out.push(ADDR_TITLES+'\\s+'+esc(l));
    return out;
  });
  const sl=lines.filter(l=>l.speaker);
  const add=(sp,ci,s,why)=>{if(!sp)return;const o=out[sp]||(out[sp]={});const v=o[ci]||(o[ci]={score:0,hits:0,why});v.score+=s;v.hits++;};
  sl.forEach((l,i)=>{
    const txt=strip(l.content).trim();
    let next=null,prev=null;
    for(let j=i+1;j<sl.length;j++)if(sl[j].speaker!==l.speaker){next=sl[j].speaker;break;}
    for(let j=i-1;j>=0;j--)if(sl[j].speaker!==l.speaker){prev=sl[j].speaker;break;}
    names.forEach((c,ci)=>forms[ci].forEach(nm=>{
      const N=`(?:ו?${nm})`;
      const snip='"'+txt.slice(0,50)+(txt.length>50?'...':'')+'"';
      // הצגה עצמית בשם מהרשימה: "שמי רויטל", "כאן מעיין"
      if(new RegExp(`(?:^|[.?!]\\s*)(?:${GREET}[\\s,]+)*${SELFI}\\s+${N}(?![א-ת])`).test(txt)){add(l.speaker,ci,4,'הצגה עצמית: '+snip);return;}
      // העברת רשות דיבור: "נעבור לרויטל", "רשות הדיבור למעיין" -> הבא בתור הוא מי שנקרא
      if(new RegExp(`${FLOOR}\\s*${N}(?![א-ת])`).test(txt)){add(next||prev,ci,2,'העבירו לו את רשות הדיבור: '+snip);return;}
      // "מעיין, ..." בתחילת הדיבור
      if(new RegExp(`^${N}\\s*${PUNCT}`).test(txt))add(next||prev,ci,2,'פנו אליו בשם: '+snip);
      // "..., מעיין?" בסוף
      else if(new RegExp(`${PUNCT}\\s*${N}\\s*[?.!]*$`).test(txt))add(next||prev,ci,2,'פנו אליו בשם: '+snip);
      // פנייה באמצע הדיבור: "שנייה. אז רגע. מלי, שומעת אותנו?" או "..., שלומית, בואי"
      else if(new RegExp(`(?:^|[.?!]\\s+)(?:${GREET}[\\s,]+)*${N}\\s*,`).test(txt)||new RegExp(`,\\s*${N}\\s*[,?]`).test(txt))add(next||prev,ci,2,'פנו אליו בשם: '+snip);
      // "תודה, רויטל" / "שלום מעיין"
      const g=new RegExp(`(?:^|[\\s,.?!])(${GREET})[\\s,]+${N}(?![א-ת])`).exec(txt);
      if(g)add(/^תודה/.test(g[1])?(prev||next):(next||prev),ci,2,'פנו אליו בשם: '+snip);
    }));
  });
  return out;
}
