// כללים שליאת כותבת במילים ("אחרי כלומר יבוא פסיק", "לפני אבל פסיק", "תמיד פסיקים לפני ואחרי כלומר",
// "המילה אכן תיכתב כך: אכן"). נשמרים ב-settings.textRules ומוחלים על כל תמליל חדש ועל התמליל הפתוח.
// כלל: {id, kind:'after'|'before'|'around'|'spell', words:[...], sign, wrong, right}
import {norm} from './learn.js';

const SIGNS=[['נקודה ופסיק',';'],['סימן שאלה','?'],['נקודתיים',':'],['נקודה','.'],['פסיקים',','],['פסיק',',']];
const SIGN_NAME={',':'פסיק','.':'נקודה',';':'נקודה ופסיק',':':'נקודתיים','?':'סימן שאלה'};
const SIGN_RE='(נקודה ופסיק|סימן שאלה|נקודתיים|נקודה|פסיקים|פסיק)';
const VERB='(?:תמיד\\s+)?(?:יבוא|יבואו|תבוא|יהיה|יהיו|בא|באה|שמים|לשים|שים|להוסיף|יתווסף|יתווספו)?';
const cleanQ=s=>String(s||'').replace(/[«»"'“”„״׳]/g,' ').replace(/\s+/g,' ').trim();
const signOf=name=>(SIGNS.find(([n])=>n===name)||[])[1]||'';
const wordsOf=s=>cleanQ(s).split(' ').map(norm).filter(Boolean);

// מנתח משפט בעברית. מחזיר {rule} או {error}
export function parseRule(text){
  let t=String(text||'').replace(/[.!]+$/,'').replace(/\s+/g,' ').trim();
  if(!t)return {error:'כתבי כלל במשפט אחד, למשל: אחרי כלומר יבוא פסיק'};
  let m;
  // תמיד פסיקים לפני ואחרי X / לפני ואחרי X תמיד פסיקים
  if((m=t.match(/^(?:תמיד\s+)?(?:פסיקים|פסיק)\s+לפני\s+ו?אחרי\s+(.+)$/))||(m=t.match(/^לפני\s+ו?אחרי\s+(.+?)\s+(?:תמיד\s+)?(?:יבואו\s+|יהיו\s+)?(?:פסיקים|פסיק)$/))){
    const w=wordsOf(m[1]);if(!w.length)return {error:'חסרה המילה'};
    return {rule:{kind:'around',words:w,sign:','}};
  }
  // אחרי X יבוא פסיק / לפני X פסיק / פסיק אחרי X
  if((m=t.match(new RegExp('^(אחרי|לפני)\\s+(.+?)\\s+'+VERB+'\\s*'+SIGN_RE+'$')))){
    const w=wordsOf(m[2]);if(!w.length)return {error:'חסרה המילה'};
    return {rule:{kind:m[1]==='אחרי'?'after':'before',words:w,sign:signOf(m[3])}};
  }
  if((m=t.match(new RegExp('^(?:תמיד\\s+)?'+SIGN_RE+'\\s+(אחרי|לפני)\\s+(.+)$')))){
    const w=wordsOf(m[3]);if(!w.length)return {error:'חסרה המילה'};
    return {rule:{kind:m[2]==='אחרי'?'after':'before',words:w,sign:signOf(m[1])}};
  }
  // המילה X תיכתב כך: Y
  if((m=t.match(/^(?:המילה\s+|הביטוי\s+)?(.+?)\s+(?:תיכתב|תכתב|ייכתב|יכתב|נכתבת|נכתב)\s*(?:כך|ככה|בצורה הזו|בצורה הזאת)?\s*[:\-–]?\s*(.*)$/))){
    const wrong=cleanQ(m[1]),right=cleanQ(m[2]);
    if(!right)return {error:'חסר איך לכתוב את המילה. למשל: המילה אכן תיכתב כך: אכן,'};
    if(wrong===right)return {error:'המילה והתיקון זהים'};
    return {rule:{kind:'spell',wrong,right}};
  }
  return {error:'לא הבנתי את הכלל. דוגמאות: "אחרי כלומר יבוא פסיק", "לפני אבל פסיק", "תמיד פסיקים לפני ואחרי לדעתי", "המילה וואטסאפ תיכתב כך: WhatsApp".'};
}

export function describeRule(r){
  const q=s=>'"'+s+'"';
  if(r.kind==='spell')return `המילה ${q(r.wrong)} תיכתב ${q(r.right)}`;
  const w=q(r.words.join(' ')),s=SIGN_NAME[r.sign]||r.sign;
  if(r.kind==='after')return `אחרי ${w} יבוא ${s}`;
  if(r.kind==='before')return `לפני ${w} יבוא ${s}`;
  return `תמיד פסיקים לפני ואחרי ${w}`;
}
// מתי זה יופעל, בעברית פשוטה
export function explainRule(r){
  if(r.kind==='spell')return `בכל תמליל חדש, וגם כשמחילים כללים על תמליל פתוח, "${r.wrong}" יוחלף ב"${r.right}".`;
  if(r.kind==='after')return `כשהמילה "${r.words.join(' ')}" באה באמצע משפט בלי סימן אחריה, יתווסף אחריה ${SIGN_NAME[r.sign]}. אם כבר יש שם סימן, לא נוגעים בו.`;
  if(r.kind==='before')return `כשבא "${r.words.join(' ')}" והמילה שלפניו בלי סימן, יתווסף ${SIGN_NAME[r.sign]} לפניו. אם כבר יש שם סימן, לא נוגעים בו.`;
  return `כשהמילה "${r.words.join(' ')}" באה באמצע משפט, יתווסף פסיק לפניה ופסיק אחריה, אלא אם כבר יש שם סימן.`;
}
export const newRuleId=()=>'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

const hasSeq=(cores,from,words)=>from>=0&&from+words.length<=cores.length&&words.every((w,i)=>cores[from+i]===w);
// הסימן שצריך להיות אחרי הטוקן a לפי הכללים, או null. cur = הסימן שיש עכשיו (נוגעים רק כשאין סימן)
export function punctRuleTo(rules,cores,a,cur){
  if(!rules||!rules.length||cur!=='')return null;
  for(const r of rules){
    if(r.kind==='spell'||!r.words||!r.words.length)continue;
    const afterHit=(r.kind==='after'||r.kind==='around')&&hasSeq(cores,a-r.words.length+1,r.words);
    const beforeHit=(r.kind==='before'||r.kind==='around')&&hasSeq(cores,a+1,r.words);
    if(afterHit||beforeHit)return {to:r.sign,rule:r};
  }
  return null;
}
export const punctRulesOf=settings=>((settings&&settings.textRules)||[]).filter(r=>r.kind!=='spell'&&r.on!==false);
// כללי כתיב בצורה של מילון קבוע (כמו כללים ידניים)
export const spellRulesOf=settings=>((settings&&settings.textRules)||[]).filter(r=>r.kind==='spell'&&r.on!==false&&r.wrong&&r.right);
export const spellAsRules=settings=>spellRulesOf(settings).map(r=>({id:'tr-'+r.id,wrong:r.wrong,right:r.right,word:true,source:'manual',mode:'always'}));
