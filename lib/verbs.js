// התאמת גוף בפעלים בעתיד: "אני לא יהיה זמינה" ← "אני לא אהיה זמינה".
// בכוונה צר ובטוח: רק כשהכינוי (אני, אתה, הוא...) צמוד לפועל, אולי עם "לא" או תואר פועל קצר באמצע,
// ורק לפעלים שבטבלה. לא מחליפים לבד: כל שינוי מוצע לאישור (סימון/רשימה), כמו שאר התיקונים בהצעה.
// סדר הצורות: אני, אתה/היא, הוא, אנחנו, את, אתם/אתן, הם/הן
const KEYS=['a','t','y','n','tI','tU','yU'];
const VERBS={
  'להיות':['אהיה','תהיה','יהיה','נהיה','תהיי','תהיו','יהיו'],
  'לבוא':['אבוא','תבוא','יבוא','נבוא','תבואי','תבואו','יבואו'],
  'ללכת':['אלך','תלך','ילך','נלך','תלכי','תלכו','ילכו'],
  'לעשות':['אעשה','תעשה','יעשה','נעשה','תעשי','תעשו','יעשו'],
  'לקבל':['אקבל','תקבל','יקבל','נקבל','תקבלי','תקבלו','יקבלו'],
  'לדעת':['אדע','תדע','ידע','נדע','תדעי','תדעו','ידעו'],
  'לרצות':['ארצה','תרצה','ירצה','נרצה','תרצי','תרצו','ירצו'],
  'לשלוח':['אשלח','תשלח','ישלח','נשלח','תשלחי','תשלחו','ישלחו'],
  'לכתוב':['אכתוב','תכתוב','יכתוב','נכתוב','תכתבי','תכתבו','יכתבו'],
  'להגיע':['אגיע','תגיע','יגיע','נגיע','תגיעי','תגיעו','יגיעו'],
  'לבדוק':['אבדוק','תבדוק','יבדוק','נבדוק','תבדקי','תבדקו','יבדקו'],
  'לחזור':['אחזור','תחזור','יחזור','נחזור','תחזרי','תחזרו','יחזרו'],
  'לראות':['אראה','תראה','יראה','נראה','תראי','תראו','יראו'],
  'להגיד':['אגיד','תגיד','יגיד','נגיד','תגידי','תגידו','יגידו'],
  'לשלם':['אשלם','תשלם','ישלם','נשלם','תשלמי','תשלמו','ישלמו'],
  'לקחת':['אקח','תקח','יקח','נקח','תקחי','תקחו','יקחו'],
  'להמשיך':['אמשיך','תמשיך','ימשיך','נמשיך','תמשיכי','תמשיכו','ימשיכו'],
  'להסכים':['אסכים','תסכים','יסכים','נסכים','תסכימי','תסכימו','יסכימו'],
};
// צורות "נ-" שהן גם בינוני/עבר ("הוא נהיה עצבני", "זה נעשה", "נשלח"): אחרי כינוי אחר לא רואים בהן טעות
const AMBIG=new Set(['נהיה','נעשה','נשלח','נראה']);
// כינוי -> הגוף הצפוי
const PRON={'אני':'a','אתה':'t','היא':'t','הוא':'y','אנחנו':'n','אנו':'n','את':'tI','אתם':'tU','אתן':'tU','הם':'yU','הן':'yU'};
// תוארי פועל שאפשר שיבואו בין הכינוי לפועל
const ADV=['לא','גם','כבר','עוד','אז','רק','פשוט','כנראה','אולי','בטח','ממש','בהחלט','אף','פעם','תמיד','מיד','מייד'];

const FORM=new Map();            // צורה -> [{verb,key}]
Object.entries(VERBS).forEach(([verb,forms])=>forms.forEach((f,i)=>{
  if(!FORM.has(f))FORM.set(f,[]);FORM.get(f).push({verb,key:KEYS[i]});
}));
export const VERB_NAMES=Object.keys(VERBS);
export function formOf(verb,key){const i=KEYS.indexOf(key);return VERBS[verb]&&i>=0?VERBS[verb][i]:null;}

// הצורה הנכונה לגוף הזה, או null אם הצורה אינה בטבלה (או מתאימה ליותר מפועל אחד)
export function agree(token,personKey){
  const hits=FORM.get(token);if(!hits||hits.length!==1)return null;
  return formOf(hits[0].verb,personKey);
}
// זוג "שגוי -> נכון" של אותו פועל בגופים שונים (מה שלימדה ב-Ctrl+5)? מחזיר פרטים, אחרת null
export function personPair(wrong,right){
  const a=FORM.get(String(wrong||'').trim()),b=FORM.get(String(right||'').trim());
  if(!a||!b||a.length!==1||b.length!==1)return null;
  if(a[0].verb!==b[0].verb||a[0].key===b[0].key)return null;
  return {verb:a[0].verb,from:a[0].key,to:b[0].key};
}

const HE='א-ת';
const pronAlt=Object.keys(PRON).sort((x,y)=>y.length-x.length).join('|');
const advAlt=ADV.join('|');
const verbAlt=[...FORM.keys()].sort((x,y)=>y.length-x.length).join('|');
const RE=new RegExp(`(?<![${HE}"'׳״])(?:כש|וש|ו|ש)?(${pronAlt})((?:[ \\t\\u00a0]+(?:${advAlt})){0,2})[ \\t\\u00a0]+(${verbAlt})(?![${HE}"'׳״])`,'g');

/* מוצא בטקסט מקומות שבהם הפועל לא מתאים לכינוי שלפניו.
   מחזיר [{index,length,pron,from,to}]; index הוא תחילת הפועל בלבד (הכינוי וה"לא" נשארים).
   skip: טווחים [a,b) לדלג עליהם (טקסט שכבר מסומן) */
export function findAgreement(s,skip=[]){
  const out=[];let m;RE.lastIndex=0;
  while((m=RE.exec(s))){
    const pron=m[1],tok=m[3],want=PRON[pron];
    const start=m.index+m[0].length-tok.length;
    if(skip.some(([a,b])=>start<b&&start+tok.length>a))continue;
    const hit=FORM.get(tok);if(!hit||hit.length!==1)continue;
    const {verb,key}=hit[0];
    if(key===want)continue;
    if(AMBIG.has(tok)&&want!=='n')continue;
    const to=formOf(verb,want);if(!to||to===tok)continue;
    out.push({index:start,length:tok.length,pron,from:tok,to});
  }
  return out;
}
