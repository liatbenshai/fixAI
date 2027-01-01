// אוצר המילים של מספרים וחודשים בעברית, ופירוק מספר במילים לערך. בלי מצב ובלי פרמטרים
export const UNITS={'אחד':1,'אחת':1,'שניים':2,'שתיים':2,'שתים':2,'שני':2,'שתי':2,'שנים':2,'שלוש':3,'שלושה':3,'שלושת':3,
  'ארבע':4,'ארבעה':4,'ארבעת':4,'חמש':5,'חמישה':5,'חמשה':5,'חמשת':5,'שש':6,'שישה':6,'ששה':6,'ששת':6,
  'שבע':7,'שבעה':7,'שבעת':7,'שמונה':8,'שמונת':8,'תשע':9,'תשעה':9,'תשעת':9};
export const TENW={'עשר':1,'עשרה':1,'עשרת':1};
export const TENS={'עשרים':20,'שלושים':30,'ארבעים':40,'חמישים':50,'שישים':60,'שבעים':70,'שמונים':80,'תשעים':90};
export const AMBIG=new Set(['שני','שתי','שנים']);
export const BIG_RE=/^(?:מיליון|מיליונים|מיליארד|מיליארדים)$/;
export const NUM_PREFIXES=['ו','ב','ל','מ','כ','ה','ש','וב','ול','ומ','וה','וכ','וש','מה','שב','של','שה','כש','לכ','בה','כשה','ושה','ומה'];
export const MONTHS={'ינואר':1,'פברואר':2,'מרץ':3,'מרס':3,'אפריל':4,'מאי':5,'יוני':6,'יולי':7,'אוגוסט':8,'ספטמבר':9,'אוקטובר':10,'נובמבר':11,'דצמבר':12};
export function nv(w){
  if(UNITS[w])return {t:'u',v:UNITS[w]};
  if(TENW[w])return {t:'ten',v:10};
  if(TENS[w])return {t:'tens',v:TENS[w]};
  if(w==='מאה')return {t:'h',v:100};
  if(w==='מאתיים')return {t:'h',v:200};
  if(w==='מאות')return {t:'hm'};
  if(w==='אלף')return {t:'k',v:1000};
  if(w==='אלפיים')return {t:'k',v:2000};
  if(w==='אלפים')return {t:'km'};
  return null;
}
export function splitPrefix(core){
  if(nv(core))return {prefix:'',rest:core};
  for(const p of NUM_PREFIXES){
    if(core.length>p.length+1 && core.startsWith(p) && nv(core.slice(p.length)))return {prefix:p,rest:core.slice(p.length)};
  }
  return null;
}
export function parseNum(cores){
  let total=0,chunk=0,slot=0,lastUnit=false,kDone=false,used=0;
  for(let k=0;k<cores.length;k++){
    let w=cores[k],vav=false;
    if(k>0 && w.startsWith('ו') && nv(w.slice(1))){w=w.slice(1);vav=true;}
    const n=nv(w); if(!n)break;
    const nxtRaw=cores[k+1]||'';
    const nxt=nv(nxtRaw);
    if(AMBIG.has(w) && !(nxt&&['ten','hm','km'].includes(nxt.t)) && !BIG_RE.test(nxtRaw))break;
    if(w==='אלף' && nxtRaw==='בית')break;
    let ok=true;
    switch(n.t){
      case 'u':
        if(slot>=3)ok=false;
        else if((slot>0||total>0) && !vav && !(nxt&&(nxt.t==='hm'||nxt.t==='km'))
          && !(slot===1&&nxt&&nxt.t==='ten'))ok=false;   // מאה תשע עשרה = 119 (צורת נטייה של 11-19 אחרי מאות)
        else {chunk+=n.v;slot=3;}
        break;
      case 'ten':
        if(lastUnit && !vav){chunk+=10;}
        else if(slot>=2)ok=false;
        else {chunk+=10;slot=2;}
        break;
      case 'tens': if(slot>=2)ok=false; else {chunk+=n.v;slot=2;} break;
      case 'h': if(slot>=1)ok=false; else {chunk+=n.v;slot=1;} break;
      case 'hm': if(!(lastUnit && chunk>=1 && chunk<=9))ok=false; else {chunk*=100;slot=1;} break;
      case 'k':
        if(kDone)ok=false;
        else if(chunk===0){total+=n.v;kDone=true;}
        else if(n.v===1000){total+=chunk*1000;chunk=0;slot=0;kDone=true;}
        else ok=false;
        break;
      case 'km': if(kDone||!(chunk>=2&&chunk<=10))ok=false; else {total+=chunk*1000;chunk=0;slot=0;kDone=true;} break;
    }
    if(!ok)break;
    lastUnit=(n.t==='u');
    used++;
  }
  return used?{value:total+chunk,used}:null;
}

// מספר שמוקרא ספרה אחרי ספרה (ת"ז, ח.פ, טלפון): "שלוש אחת שתיים" ← "312"
export const DIGIT_W={'אפס':0,'אחת':1,'אחד':1,'שתיים':2,'שתים':2,'שניים':2,'שלוש':3,'שלושה':3,'ארבע':4,'ארבעה':4,'חמש':5,'חמישה':5,'שש':6,'שישה':6,'שבע':7,'שבעה':7,'שמונה':8,'תשע':9,'תשעה':9};
export const ID_KEY_RE=/(?:ת\.ז\.?|ת"ז|ת״ז|תעודת זהות|ח\.פ\.?|ח"פ|ח״פ|חברה פרטית|ע\.מ\.?|ע"מ|עוסק מורשה|טלפון|פלאפון|נייד|מספר|מס'|חשבון|תיק|סניף|קוד|מיקוד|ת\.ד\.?)$/;
export function digitOf(w){
  if(/^\d+$/.test(w))return w;
  const c=w.replace(/^ו/,'');
  return c in DIGIT_W?String(DIGIT_W[c]):(w in DIGIT_W?String(DIGIT_W[w]):null);
}
