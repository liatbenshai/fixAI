import {useRef,useState} from 'react';
import {shortOf} from '../../../lib/names.js';
import {setSpeakerOn} from '../dom.js';

// דוברים בתמליל: שינוי שם, החלפה, איחוד, מחיקה, אות, והעברת פסקאות מסומנות, עם ביטול לפעולה האחרונה.
// הועבר מ-WorkScreen.js בלי שינוי התנהגות.
export function useSpeakerOps({ed,speakers,setSpeakers,spRef,recount,dirty,setMsg,kind,roster,onDrop}){
  /* ---------- דוברים ---------- */
  // שינוי שמות בכל הפסקאות לפי מיפוי {שם ישן: שם חדש}, עם הצבע של הדובר החדש
  // לפני כל שינוי של דוברים בכל התמליל נשמר עותק, כדי שאפשר יהיה לבטל
  const spUndo=useRef(null);const [canUndoSp,setCanUndoSp]=useState('');
  function snapSp(what){spUndo.current={html:ed.current.innerHTML,speakers:spRef.current.map(x=>({...x}))};setCanUndoSp(what);}
  function undoSp(){
    const u=spUndo.current;if(!u)return;
    ed.current.innerHTML=u.html;spRef.current=u.speakers;setSpeakers(u.speakers);
    spUndo.current=null;setCanUndoSp('');recount();dirty();setMsg('הפעולה על הדוברים בוטלה.');
  }
  function relabel(map,list,what){
    snapSp(what||'שינוי דוברים');
    const byName=Object.fromEntries(list.map(s=>[s.name,s]));
    ed.current.querySelectorAll('b.sp').forEach(b=>{
      const n=b.textContent.replace(/:\s*$/,'');
      if(n in map){const t=map[n];b.textContent=t+':';b.style.color=(byName[t]&&byName[t].color)||'';}
    });
    setSpeakers(list);recount();dirty();
  }
  // שינוי שם: נשמר ביציאה מהשדה או ב-Enter. שם של דובר אחר שקיים = איחוד
  function renameSpeaker(i,name){
    name=name.trim();const old=speakers[i].name;
    if(!name||name===old)return;
    // ישיבה: שם מרשימת המשתתפים של הלקוח מביא איתו את השם המלא והתפקיד
    const ros=kind==='meeting'&&roster.find(c=>c.full&&(c.name.trim()===name||c.full.trim()===name));
    if(ros&&!speakers.some((s,k)=>k!==i&&(s.name===shortOf(ros.full)))){setFull(i,ros.full);return;}
    const j=speakers.findIndex((s,k)=>k!==i&&s.name===name);
    if(j>=0){
      if(!confirm(`"${name}" כבר קיים. לאחד את כל הפסקאות של "${old}" לתוך "${name}"?\n\nאחרי איחוד יישאר רק "${name}". אם רצית להחליף ביניהם, בטלי כאן ובחרי ב-⋯ "החלפה עם ${name}".`)){setSpeakers(sp=>[...sp]);return;}
      mergeSpeaker(i,j);return;
    }
    relabel({[old]:name},speakers.map((s,k)=>k===i?{...s,name}:s));
  }
  function swapSpeaker(i,j){
    const a=speakers[i],b=speakers[j];
    relabel({[a.name]:b.name,[b.name]:a.name},speakers,`החלפה בין ${a.name} ל${b.name}`);
    setMsg(`הוחלפו: כל מה שהיה "${a.name}" הוא עכשיו "${b.name}", ולהפך.`);
  }
  function mergeSpeaker(i,j){
    const a=speakers[i],b=speakers[j];
    relabel({[a.name]:b.name},speakers.filter((s,k)=>k!==i),`איחוד ${a.name} לתוך ${b.name}`);
    setMsg(`כל הפסקאות של "${a.name}" עברו ל"${b.name}".`);
  }
  function removeSpeaker(i){const s=speakers[i];relabel({},speakers.filter((x,k)=>k!==i));if(s&&onDrop)onDrop(s);}
  // שינוי האות של דובר. אם האות תפוסה, שני הדוברים מתחלפים באותיות
  // לחיצה על האות בכרטיס הדוברים והקלדת אות אחרת. אם האות של דובר אחר, הם מתחלפים
  function setCode(i,v){
    v=String(v||'').trim().slice(-1);v={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'}[v]||v;
    if(!v||v===speakers[i].code)return;
    if(!/[א-תA-Za-z]/.test(v)){setMsg('האות צריכה להיות אות, בלי מספרים וסימנים.');return;}
    const j=speakers.findIndex((x,k)=>k!==i&&x.code===v);
    setSpeakers(sp=>sp.map((x,k)=>k===i?{...x,code:v}:k===j?{...x,code:speakers[i].code}:x));dirty();
    setMsg(j>=0?`האות ${v} הייתה של "${speakers[j].name}", ועכשיו שלו ${speakers[i].code}.`:`"${speakers[i].name}": מקלידים ${v} ואז Tab.`);
  }
  // הדובר הזה לכל הפסקאות שמסומנות בתמליל (גם אם הסימון מתחיל או נגמר באמצע פסקה)
  const selRange=useRef(null);
  function assignSelected(i){
    const r=selRange.current;const sp=speakers[i];
    if(!r||!ed.current.contains(r.commonAncestorContainer)){setMsg('קודם מסמנים בתמליל את הפסקאות (גוררים עם העכבר), ואז בוחרים כאן.');return;}
    const ps=[...ed.current.querySelectorAll('p')].filter(p=>r.intersectsNode(p)&&!p.classList.contains('h1')&&!p.classList.contains('h2')&&!p.classList.contains('h3')&&!p.classList.contains('tagline'));
    if(!ps.length)return;
    snapSp(`${ps.length} פסקאות ל${sp.name}`);
    ps.forEach(p=>setSpeakerOn(p,sp,true));
    recount();dirty();setMsg(`${ps.length} פסקאות עברו ל"${sp.name}".`);
  }
  function spAction(i,v){
    if(!v)return;const [kind,j]=v.split(':');
    if(kind==='sel'){assignSelected(i);return;}
    if(kind==='swap')swapSpeaker(i,+j);
    else if(kind==='merge')mergeSpeaker(i,+j);
    else if(kind==='del')removeSpeaker(i);
  }
  // ישיבה: שם מלא ותפקיד לרשימת המשתתפים, ובתמליל הקיצור (עו"ד י. כהן)
  function setFull(i,v){
    v=v.trim();const s0=speakers[i];if((s0.full||'')===v)return;
    // שיחה רגילה: השם ברשימת הדוברים בראש התמליל בלבד. בתמליל עצמו השם לא משתנה
    if(kind!=='meeting'){setSpeakers(speakers.map((x,k)=>k===i?{...x,full:v||undefined}:x));dirty();return;}
    const short=shortOf(v);
    const clash=short&&speakers.some((x,k)=>k!==i&&x.name===short);
    const list=speakers.map((x,k)=>k===i?{...x,full:v,name:short&&!clash?short:x.name}:x);
    if(short&&!clash&&short!==s0.name)relabel({[s0.name]:short},list);else{setSpeakers(list);dirty();}
    if(clash)setMsg(`"${short}" כבר קיים בין הדוברים, אז השם בתמליל לא שונה.`);
  }
  return {canUndoSp, snapSp, undoSp, renameSpeaker, swapSpeaker, setCode, selRange, spAction, setFull};
}
