// תבניות לסוגי שיחה: אילו תפקידים בדרך כלל יש, איך רושמים תיאור, ומה מבנה השיחה
// התבנית רק מציעה תפקידים ומוסיפה ל-Claude הסבר על מבנה השיחה. היא לעולם לא קובעת שם בעצמה:
// שם נקבע רק מראיה (פנייה בשם, הצגה עצמית, תפקיד מפורש, דף מקליט, סדר שסימנת)
export const TEMPLATES=[
  {id:'legal',label:'דיון משפטי / חקירה',
    match:/בית דין|בית משפט|שימוע|חקירה|דיון משפטי|משפט|גישור|בוררות/,
    roles:[
      {role:'שופט',desc:'מנהל את הדיון, נותן רשות דיבור, מכריע'},
      {role:'תובע',desc:'הצד שהגיש את התביעה'},
      {role:'נתבע',desc:'הצד שנגדו הוגשה התביעה'},
      {role:'ב"כ התובע',desc:'עורך הדין של התובע'},
      {role:'ב"כ הנתבע',desc:'עורך הדין של הנתבע'},
      {role:'עד',desc:'עד מטעם התובע, מעיד אחרי שהשופט קורא לו'},
      {role:'מזכירת ביה"ד',desc:'מקריאה פרטים, מדברת מעט'}],
    guide:`This is a legal hearing or cross examination. Typical structure: the judge opens and gives the floor and usually calls each witness by name ("העד הבא", "נא לעלות לדוכן"); a lawyer examines a witness by asking questions and the witness answers them, so questions and answers alternate; a lawyer addresses the judge as "כבוד השופט" and the other lawyer as "חברי"; the judge addresses a party or a lawyer by title or name. The transcriber may list witnesses in the order they testify: that order is only a hint for when a new witness starts, and you may rely on it only after the judge or the lawyer actually calls or introduces that witness in the text. Without such a call, leave p=-1.`},
  {id:'family',label:'שיחה משפחתית / בין בני זוג',
    match:/משפחה|בני זוג|מתגרש|הורה|ילד/,
    roles:[
      {role:'אבא',desc:'אבא של הילד'},{role:'אמא',desc:'אמא של הילד'},
      {role:'הבן',desc:'הילד של שניהם'},{role:'הבת',desc:'הילדה של שניהם'},
      {role:'סבא',desc:''},{role:'סבתא',desc:''}],
    guide:`This is a family conversation (for example parents who are separating and their child). People address each other by name or by relation ("אבא", "אמא", "שלומי"). A relation word said TO someone ("אבא, תקשיב") identifies the person addressed as the father; the same word said BY someone about themselves ("אני אבא שלך") identifies the speaker. A relation mentioned about a third person ("אבא שלי אמר") identifies nobody in the conversation. Children usually say fewer words per turn, but never decide by style alone.`},
  {id:'phone',label:'שיחת טלפון',
    match:/טלפון|טלפונית|שיחה עם|נציג/,
    roles:[
      {role:'מתקשר',desc:'מי שהתקשר ופותח את השיחה'},
      {role:'נציג',desc:'עונה לשיחה, מציג את עצמו ואת החברה'},
      {role:'לקוח',desc:''}],
    guide:`This is a phone call, usually two people. The one who answers usually opens ("שלום, כאן ...", "הלו") and introduces themselves or the company; the caller then states why they call. Turns alternate between the two. Introductions and greetings with a name are strong evidence; a third person who joins or is put on hold is usually announced ("רגע, אני מעביר אותך ל...").`},
  {id:'plenary',label:'ישיבת מליאה / מועצה',
    match:/מליאה|מועצה|ועדה|דירקטוריון|ישיבה|ועידה/,
    roles:[
      {role:'יו"ר',desc:'מנהל את הישיבה, נותן רשות דיבור'},
      {role:'חבר מועצה',desc:''},{role:'מזכיר',desc:'מקריא סעיפים, רושם החלטות'},
      {role:'נציג',desc:'מגיש נושא לישיבה'}],
    guide:`This is a formal plenary or council meeting. The chair opens, reads the agenda items, and gives the floor by name or title ("חבר המועצה כהן, בבקשה"); the person who speaks right after being given the floor is that person. Speakers usually start by thanking the chair ("תודה אדוני היו"ר") and often address colleagues as "חברי" plus a name or title. A vote is called by the chair and answered by many people at once, which should stay unassigned.`},
  {id:'video',label:'סרטון / ראיון / הרצאה',
    match:/וידאו|וידיאו|סרטון|ראיון|הרצאה|פודקאסט|וובינר|הקלטת/,
    roles:[
      {role:'מראיין',desc:'שואל את השאלות ומציג את האורח'},
      {role:'מרואיין',desc:'עונה, האורח הראשי'},
      {role:'מרצה',desc:'מדבר רוב הזמן'},
      {role:'שואל מהקהל',desc:'שואל בסוף ההרצאה'}],
    guide:`This is a video, interview or lecture. The host usually introduces the guest by name at the start ("איתנו היום ...") and asks questions; the guest answers. A lecturer talks most of the time; audience questions come late and are usually answered by the lecturer. Voiceover or narrator parts are a separate person only if the text or notes say so. Introduction by the host naming the guest is strong evidence for the guest; without an introduction by name, leave p=-1.`},
];

export function templateOf(typeOrId){
  const s=String(typeOrId||'').trim();
  if(!s)return null;
  return TEMPLATES.find(t=>t.id===s)||TEMPLATES.find(t=>t.match.test(s))||null;
}

// תוכן שנשלח ל-Claude על מבנה השיחה (בצד השרת, לפי מזהה התבנית)
export const guideOf=id=>{const t=TEMPLATES.find(x=>x.id===id);return t?t.guide:'';};

/* תיאור חופשי של דובר ("גבר, מתגרש משלומית"): רק המשפט הראשון, בלי "של פלוני", משמש כתפקיד לפניות.
   "אבא של שלומי" -> "אבא", "הבן שלהם" נשאר. לא משתמשים בשאר התיאור לזיהוי חוקי, רק Claude מקבל אותו */
export function descHead(desc){
  const s=String(desc||'').trim();
  if(!s)return '';
  return s.split(/[,;.\n]|\sשל\s|\sעם\s|\sמ(?=[א-ת]{3})/)[0].trim();
}
// מין לפי תיאור שכתב במפורש "גבר" או "אישה"
export function genderOfDesc(desc){
  const s=' '+String(desc||'').replace(/[,.;]/g,' ')+' ';
  const f=/\sאישה\s|\sאשה\s|\sנקבה\s/.test(s),m=/\sגבר\s|\sאיש\s|\sזכר\s/.test(s);
  return f&&!m?'f':m&&!f?'m':'';
}
