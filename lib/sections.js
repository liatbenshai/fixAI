// סעיפים בתמליל ישיבה: קריאת רשימת הכותרות מהעורך, וכתיבת כותרת חדשה במקום שנבחר.
// הכותרות הן אותן פסקאות p.h1 / p.h2 / p.h3 שנוצרות גם כשמקלידים "סעיף 3: נושא" ו-Enter, כך שהייצוא לא משתנה.
import {subNumber} from './doc.js';

const LVL=p=>p.classList.contains('h1')?1:p.classList.contains('h2')?2:p.classList.contains('h3')?3:0;
export const isHead=p=>!!p&&p.nodeName==='P'&&LVL(p)>0;

// כל הכותרות לפי הסדר: [{el,lvl,text}]
export function listSections(root){
  if(!root)return [];
  return [...root.querySelectorAll('p.h1,p.h2,p.h3')].map(el=>({el,lvl:LVL(el),text:el.textContent.trim()}));
}
// הכותרת שהפסקה p נמצאת תחתיה (האחרונה שלפניה או היא עצמה)
export function sectionOf(root,p){
  if(!root||!p)return null;let last=null;
  for(const el of root.querySelectorAll('p')){if(isHead(el))last=el;if(el===p)break;}
  return last;
}
// הטקסט שנכתב לכותרת חדשה: lvl 1 = "3. נושא", lvl 3 = "3.1 נושא", lvl 2 (החלטה) = כמו שהוקלד
export function headingText(root,beforeEl,lvl,title){
  title=String(title||'').trim();
  const all=[...root.querySelectorAll('p')];
  const prev=all.slice(0,beforeEl?all.indexOf(beforeEl):all.length).filter(isHead);
  if(lvl===1)return (prev.filter(x=>x.classList.contains('h1')).length+1)+'. '+title;
  if(lvl===3)return subNumber(prev.filter(x=>LVL(x)!==2).map(x=>({h:LVL(x),text:x.textContent})))+' '+title;
  return /^(?:ה)?החלט/.test(title)?title:'החלטה: '+title;
}
// כותרת חדשה באמצע התמליל מזיזה את המספרים. אם המספור היה רץ ברצף (1,2,3...), מסדרים אותו מחדש. מחזיר true אם שונה משהו
export function resequence(root){
  const hs=listSections(root).filter(h=>h.lvl!==2);
  const h1=hs.filter(h=>h.lvl===1);
  const seq=h1.every((h,i)=>{const m=h.text.match(/^(\d+)\.\s/);return m&&+m[1]===i+1;});
  const rest=t=>t.replace(/^\d+(?:\.\d+)*\.?\s+/,'');
  let changed=false;
  // מספור לא רצוף (למשל "סעיף 5" שהוקלד בכוונה) נשאר כמו שהוא; רק מתקנים כשכל הרשימה רצה
  const setT=(el,t)=>{if(el.textContent!==t){el.textContent=t;changed=true;}};
  if(seq)h1.forEach((h,i)=>setT(h.el,(i+1)+'. '+rest(h.text)));
  let sec=0,sub=0;
  hs.forEach(h=>{
    if(h.lvl===1){const m=h.el.textContent.match(/^(\d+)\./);sec=m?+m[1]:sec+1;sub=0;}
    else if(/^\d+\.\d+\s/.test(h.text)){sub++;if(seq)setT(h.el,sec+'.'+sub+' '+rest(h.text));}
  });
  return changed;
}
