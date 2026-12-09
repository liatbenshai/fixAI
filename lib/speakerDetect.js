// זיהוי דוברים מתוך התמליל: שמות (פנייה, הצגה עצמית, תודה) ומין (פעלים, פניות)
import {nv,splitPrefix,MONTHS} from './hebWords.js';
const stripMk=s=>s.replace(/[⁦⁨⁩]/g,'');
/* ================================================================
   זיהוי דוברים: שם ומין
   ================================================================ */
export const GV=[['חושב','חושבת'],['יודע','יודעת'],['אומר','אומרת'],['הולך','הולכת'],['מבין','מבינה'],['צריך','צריכה'],
 ['יכול','יכולה'],['בטוח','בטוחה'],['מוכן','מוכנה'],['שמח','שמחה'],['עובד','עובדת'],['זוכר','זוכרת'],['מרגיש','מרגישה'],
 ['מדבר','מדברת'],['שואל','שואלת'],['מבקש','מבקשת'],['מסכים','מסכימה'],['חוזר','חוזרת'],['נמצא','נמצאת'],['יושב','יושבת'],
 ['מכיר','מכירה'],['אוהב','אוהבת'],['שומע','שומעת'],['כותב','כותבת'],['מתכוון','מתכוונת'],['מספר','מספרת'],['נותן','נותנת'],
 ['לוקח','לוקחת'],['מקבל','מקבלת'],['משלם','משלמת'],['מטפל','מטפלת'],['מציע','מציעה'],['מסביר','מסבירה'],['מאמין','מאמינה'],
 ['מצטער','מצטערת'],['עייף','עייפה'],['יוצא','יוצאת'],['נשאר','נשארת'],['מתקשר','מתקשרת'],['גר','גרה'],['רגוע','רגועה'],
 ['מודאג','מודאגת'],['עסוק','עסוקה'],['נשוי','נשואה'],['גרוש','גרושה'],['מתחיל','מתחילה'],['מגיע','מגיעה'],['מחליט','מחליטה'],
 ['מכין','מכינה'],['מבטיח','מבטיחה'],['מתנצל','מתנצלת'],['מקשיב','מקשיבה'],['מעדיף','מעדיפה'],['מפחד','מפחדת'],['כועס','כועסת'],
 ['עצוב','עצובה'],['מרוצה','מרוצה'],['סגור','סגורה'],['בהריון','בהריון'],['זקוק','זקוקה'],['חייב','חייבת'],['רשאי','רשאית']];
const MASC=new Set(GV.map(p=>p[0]).filter(w=>!GV.some(q=>q[1]===w)));
const FEM =new Set(GV.map(p=>p[1]).filter(w=>!GV.some(q=>q[0]===w)));
const FEM_IMP=new Set(['תגידי','תקשיבי','שמעי','תראי','תסבירי','תספרי','תחכי','תעני','תשבי','בואי','תביאי','תני','תסתכלי','תחשבי','תזכרי']);
const MASC_IMP=new Set(['שמע','בוא','תסתכל','תחשוב','תזכור']);
const HEB_STOP=new Set(('אני את אתה הוא היא אנחנו אנו אתם אתן הם הן זה זאת זו זהו זוהי כן לא נכון בסדר טוב רגע שנייה שניה מה מי איך למה מתי איפה '+
 'כמה אז גם רק עוד כבר עכשיו פה שם כאן היום מחר אתמול אוקיי אוקי אה אהה אמ אממ יאללה תודה בבקשה סליחה שלום הנה ככה כאילו בעצם '+
 'באמת ממש מאוד יותר פחות הכל הכול כל משהו מישהו אחד אחת נו וואו יופי מעולה סבבה ברור בטח אולי לי לך לו לה לנו לכם שלי שלך שלו שלה '+
 'שלנו איתך איתי אותך אותי אותו אותה חבר חברה חברים אמא אבא גברת אדוני מר כבודו כבודה השופט השופטת ובכן לכן אבל ואז כי אם או של על עם '+
 'אל בין אחרי לפני תמיד לפעמים עדיין שוב שתי שני שלושה הכי פשוט נראה חושב חושבת יודע יודעת רואה אמרתי אמרת אמר אמרה בוקר ערב לילה '+
 'צהריים יום שבוע חודש שנה זמן דבר דברים בעיה כסף בית ילד ילדה ילדים מדבר מדברת תראה תראי תקשיב תקשיבי שמע שמעי תגיד תגידי תשמע '+
 'תשמעי די בוא בואי חכה חכי מותק חמוד חמודה יקירי יקירתי נשמה אחי אחותי מאמי יא בדיוק לגמרי חבל מצוין נהדר ודאי אפשר אסור צריך '+
 'נכונה הלו היי הי ביי להתראות כבוד אדון עורך עורכת דין ד"ר עו"ד שאלה תשובה סוף התחלה מקודם אחר כך').split(/\s+/));
const NAMEW='[א-ת][א-ת\'"]{1,14}';
const isName=w=>!!w && /^[א-ת][א-ת'"]{1,14}$/.test(w) && !HEB_STOP.has(w) && !HEB_STOP.has(w.replace(/^ו/,'')) && !nv(w) && !splitPrefix(w) && !MONTHS[w];
function cleanName(cap){
  const ws=cap.trim().split(/\s+/);
  if(!isName(ws[0]))return null;
  return (ws[1]&&isName(ws[1]))?ws[0]+' '+ws[1]:ws[0];
}
const RE_SELF=[
  new RegExp(`(?:שמי|קוראים לי|השם שלי(?: הוא| זה)?)\\s+(${NAMEW}(?:\\s+${NAMEW})?)`,'g'),
  new RegExp(`(?:^|[,.?!]\\s*)(?:שלום|היי|הי|הלו|בוקר טוב|ערב טוב|צהריים טובים)[,\\s]+(?:אני|זה|זו|זאת|כאן|מדבר|מדברת)\\s+(${NAMEW}(?:\\s+${NAMEW})?)`,'g'),
  new RegExp(`^(?:מדבר|מדברת|כאן)\\s+(${NAMEW}(?:\\s+${NAMEW})?)`,'g')
];
const RE_GREET=new RegExp(`(?:^|[,.?!]\\s*)(?:שלום|היי|הי|בוקר טוב|ערב טוב|צהריים טובים|כן|סליחה|רגע)[,\\s]+(${NAMEW})(?=\\s*[,.?!]|\\s*$)`,'g');
const RE_THANKS=new RegExp(`(?:תודה(?: רבה)?|יישר כוח)[,\\s]+(${NAMEW})(?=\\s*[,.?!]|\\s*$)`,'g');
const RE_VOC_END=new RegExp(`,\\s*(${NAMEW})\\s*[?.!]?\\s*$`);
const RE_VOC_START=new RegExp(`^(${NAMEW}),\\s`);
const RE_TITLE=new RegExp(`(עו"ד|עו״ד|עורך הדין|עורכת הדין|גברת|גב'|מר|ד"ר|דוקטור|כבוד השופטת|כבוד השופט|השופטת|השופט)\\s+(${NAMEW})`,'g');
const FEM_TITLES=/^(?:גברת|גב'|עורכת הדין|השופטת|כבוד השופטת)$/;
const MASC_TITLES=/^(?:מר|עורך הדין|השופט|כבוד השופט)$/;

export function analyzeSpeakers(lines){
  const info={},order=[];
  const sl=lines.filter(l=>l.speaker);
  sl.forEach(l=>{
    if(!info[l.speaker]){info[l.speaker]={count:0,m:0,f:0,names:{},why:{}};order.push(l.speaker);}
    info[l.speaker].count++;
  });
  const vote=(sp,name,score,why)=>{
    if(!sp||!name)return;
    const t=info[sp];t.names[name]=(t.names[name]||0)+score;
    if(!t.why[name])t.why[name]=why;
  };
  sl.forEach((l,i)=>{
    const me=info[l.speaker];
    const txt=stripMk(l.content);
    let next=null,prev=null;
    for(let j=i+1;j<sl.length;j++)if(sl[j].speaker!==l.speaker){next=sl[j].speaker;break;}
    for(let j=i-1;j>=0;j--)if(sl[j].speaker!==l.speaker){prev=sl[j].speaker;break;}
    const target=next||prev;
    const snip=s=>'"'+s.trim().slice(0,40)+'"';
    for(const m of txt.matchAll(/(?<![א-ת])(?:אני|הייתי)\s+(?:(?:לא|גם|רק|כבר|עדיין|באמת|ממש|מאוד|פשוט|עוד|די|קצת)\s+)?([א-ת]+)/g)){
      if(MASC.has(m[1]))me.m++; else if(FEM.has(m[1]))me.f++;
    }
    if(target){
      const t=info[target];
      t.m+=(txt.match(/(?<![א-ת])אתה(?![א-ת])/g)||[]).length;
      for(const m of txt.matchAll(/(?<![א-ת])את\s+(?:(?:לא|גם|רק|כבר|עדיין|באמת|ממש|פשוט|עוד)\s+)?([א-ת]+)/g)) if(FEM.has(m[1]))t.f++;
      txt.split(/[\s,.?!]+/).forEach(w=>{if(FEM_IMP.has(w))t.f++; else if(MASC_IMP.has(w))t.m++;});
    }
    RE_SELF.forEach(re=>{re.lastIndex=0;for(const m of txt.matchAll(re)){const n=cleanName(m[1]);if(n)vote(l.speaker,n,5,'הצגה עצמית: '+snip(m[0]));}});
    if(target){
      for(const m of txt.matchAll(RE_GREET)){if(isName(m[1]))vote(target,m[1],2,'פנייה: '+snip(m[0]));}
      const vs=txt.match(RE_VOC_START);if(vs&&isName(vs[1]))vote(target,vs[1],1,'פנייה: '+snip(txt));
      const ve=txt.match(RE_VOC_END);if(ve&&isName(ve[1]))vote(target,ve[1],1,'פנייה: '+snip(txt.slice(-40)));
      for(const m of txt.matchAll(RE_TITLE)){
        if(!isName(m[2]))continue;
        vote(target,m[1]+' '+m[2],2,'פנייה: '+snip(m[0]));
        if(FEM_TITLES.test(m[1]))info[target].f+=3; else if(MASC_TITLES.test(m[1]))info[target].m+=3;
      }
    }
    const thx=prev||next;
    if(thx)for(const m of txt.matchAll(RE_THANKS)){if(isName(m[1]))vote(thx,m[1],2,'תודה בשם: '+snip(m[0]));}
  });
  const cands=[];
  order.forEach(sp=>Object.entries(info[sp].names).forEach(([n,sc])=>cands.push({sp,n,sc})));
  cands.sort((a,b)=>b.sc-a.sc);
  const usedN=new Set();
  cands.forEach(c=>{
    const t=info[c.sp];
    if(t.name||usedN.has(c.n)||c.sc<2)return;
    t.name=c.n;t.nameWhy=t.why[c.n];usedN.add(c.n);
  });
  order.forEach(sp=>{const t=info[sp];t.gender=t.f>t.m?'f':(t.m>t.f?'m':'');});
  return {info,order};
}
/* ---------- פירוק שורות ---------- */
// חותמת הזמן הראשונה בשורה, בשניות (null אם אין)
