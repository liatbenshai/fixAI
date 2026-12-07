'use client';
// החלפה אוטומטית בזמן הקלדה, כמו AutoCorrect בוורד. רשימת ההחלפות נקבעת בהגדרות.
export const DEFAULT_AUTOCORRECT=[["ע'ד",'עורך דין']];
const PREFIX=/^(ו|ב|ל|ה|מ|ש|כ|וב|ול|וה|ומ|וש|שב|של|שה|מה|כש)/;
// התווים שמסיימים מילה ומפעילים את ההחלפה
export const isTrigger=e=>!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key===' '||e.key==='Enter'||/^[,.?!:;)]$/.test(e.key));

function lookup(word,map){
  if(map.has(word))return map.get(word);
  // מילה עם תחילית: "לע'ד" ← "לעורך דין"
  const m=word.match(PREFIX);
  if(m)for(let k=m[1].length;k>=1;k--){const rest=word.slice(k);if(map.has(rest))return word.slice(0,k)+map.get(rest);}
  return null;
}

/* בודק את המילה שלפני הסמן ומחליף אותה אם היא ברשימה.
   ההחלפה נעשית כהקלדה, כך ש-Ctrl+Z מחזיר אותה. מחזיר true אם הוחלף */
export function autoCorrectAtCaret(list){
  if(!list||!list.length)return false;
  const sel=getSelection();if(!sel.rangeCount)return false;
  const r=sel.getRangeAt(0);if(!r.collapsed)return false;
  const n=r.startContainer,o=r.startOffset;
  if(n.nodeType!==3)return false;
  const before=n.data.slice(0,o);
  const m=before.match(/(^|[\s ("'״])([^\s ]+)$/);
  if(!m)return false;
  let word=m[2];
  // גרש או מירכאות בתחילת המילה הם ציטוט, לא חלק מהמילה
  const lead=(word.match(/^["'(]+/)||[''])[0];word=word.slice(lead.length);
  if(!word)return false;
  const map=new Map(list.filter(([f,t])=>f&&t).map(([f,t])=>[f.trim(),t]));
  const rep=lookup(word,map);
  if(rep==null||rep===word)return false;
  const wr=document.createRange();wr.setStart(n,o-word.length);wr.setEnd(n,o);
  sel.removeAllRanges();sel.addRange(wr);
  if(!document.execCommand('insertText',false,rep)){
    wr.deleteContents();const t=document.createTextNode(rep);wr.insertNode(t);
    const c=document.createRange();c.setStartAfter(t);c.collapse(true);
    sel.removeAllRanges();sel.addRange(c);
  }
  return true;
}
