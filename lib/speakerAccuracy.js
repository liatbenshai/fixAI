// מדידת דיוק הזיהוי: בכל עבודה שסיימת, מי שהמערכת שייכה לפסקה (baseline) מול מי שנשאר אחרי התיקונים שלך (final).
// פסקה שהדובר שלה לא השתנה = הזיהוי צדק. מחלקים לפי אורך הפסקה ולפי מקום בשיחה, כדי לראות איפה הוא טועה.
import {normW} from './recorderSheet.js';
import {parseLines} from './engine.js';

const LINE=/^([^\t:]{1,40}):\t(.*)$/;
const GENERIC=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
const keyOf=t=>normW(t).slice(0,4).join(' ');
export const parsePlain=txt=>String(txt||'').split('\n').map(l=>{const m=l.match(LINE);return m?{speaker:m[1].trim(),text:m[2]}:null;}).filter(Boolean);

// "לפני": הנוסח בבסיס אם הוא עם תוויות דובר, אחרת הטקסט הגולמי שנשמר בעבודה (אחרי הזיהוי החכם).
// בבסיס (baseline) נשמר רק התוכן בלי שמות דוברים, ולכן בלי ה-raw אין מה להשוות.
export function beforeLines(j){
  const a=parsePlain(j.baseline);if(a.length)return a;
  if(!j.raw)return [];
  return String(j.raw).split('\n').map(l=>{const p=parseLines(l)[0];return p&&p.speaker?{speaker:String(p.speaker).trim(),text:p.content}:null;}).filter(Boolean);
}

export const BUCKETS=[{id:'s',label:'שורה קצרה (עד 3 מילים)',max:3},{id:'m',label:'בינונית (4 עד 12 מילים)',max:12},{id:'l',label:'ארוכה (13 מילים ומעלה)',max:1e9}];
const bucketOf=n=>BUCKETS.find(b=>n<=b.max).id;

/* jobs: [{baseline,final}]. מחזיר {total, ok, byLen:{s,m,l:{n,ok}}, turn:{n,ok}, same:{n,ok}, jobs, pairs:[{was,now,n}]}
   turn = פסקה שהדובר שלה שונה מהקודמת בגרסה הסופית (חילוף דוברים), same = המשך של אותו דובר */
export function measureAccuracy(jobs){
  const out={seen:0,noBefore:0,noMatch:0,jobs:0,total:0,ok:0,byLen:{s:{n:0,ok:0},m:{n:0,ok:0},l:{n:0,ok:0}},turn:{n:0,ok:0},same:{n:0,ok:0},pairs:[]};
  const pm=new Map();
  (jobs||[]).forEach(j=>{
    out.seen++;const a=beforeLines(j),b=parsePlain(j.final);if(!a.length||!b.length){out.noBefore++;return;}
    let used=0,at=0;
    a.forEach(l=>{
      const k=keyOf(l.text);if(!k)return;
      let q=-1;for(let x=at;x<Math.min(b.length,at+6);x++)if(keyOf(b[x].text)===k){q=x;break;}
      if(q<0)return;at=q+1;
      const was=l.speaker,now=b[q].speaker;
      if(GENERIC.test(now))return;   // בלי שם סופי אין מה למדוד מולו
      const ok=was===now,len=bucketOf(normW(l.text).length);
      const turn=q>0&&b[q-1].speaker!==now?'turn':'same';
      out.total++;used++;if(ok)out.ok++;
      out.byLen[len].n++;if(ok)out.byLen[len].ok++;
      out[turn].n++;if(ok)out[turn].ok++;
      if(!ok){const pk=was+'\u0001'+now;pm.set(pk,(pm.get(pk)||0)+1);}
    });
    if(used)out.jobs++;else out.noMatch++;
  });
  out.pairs=[...pm.entries()].map(([k,n])=>{const [was,now]=k.split('\u0001');return {was,now,n};}).sort((x,y)=>y.n-x.n).slice(0,12);
  return out;
}
