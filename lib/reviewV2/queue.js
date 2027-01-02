// תור ראיות, לא תור תיקונים. כל פסקה מופיעה פעם אחת, עם כל הסיבות שנאספו.
import {annotateOverlap,overlapMark} from '../speakerV2/overlapMarks.js';
import {isProvisional} from '../speakerV2/policy.js';

export const REVIEW_KINDS={speaker:'שיוך דובר',voice:'ראיות קול/תוכן/מקליט',overlap:'חפיפה או חילופי דובר',text:'תיקונים ומילים לבדיקה',learning:'ראיות מעבודות קודמות',fidelity:'הבדל בין נוסחים',unclear:'לא ברור'};
const riskLabels={missing:'השמטה אפשרית',added:'תוספת אפשרית',replacement:'החלפת נוסח'};
const generic=/^(?:דובר|דוברת|speaker)\s*\d*$/i;
const timeValue=t=>Number.isFinite(t)&&t>=0?t:null;
const reason=(kind,label,detail='')=>({kind,label,detail});
export function buildReviewQueue(rows,changes=[],evidence=[],learning=[]){
  const map=new Map(rows.map(r=>[r.row,{...r,reasons:[]}]));
  const add=(row,r)=>{const item=map.get(row);if(item)item.reasons.push(r);};
  const overlap=new Map(annotateOverlap(rows).map(r=>[r.row,r.overlap]));
  for(const r of rows){
    if(r.skip)continue;
    if(r.unsure)add(r.row,reason('speaker','הדובר סומן כלא בטוח'));
    if(r.chk)add(r.row,reason('speaker','שיוך דובר לבדיקה',typeof r.chk==='string'?r.chk:''));
    if(r.speaker&&!r.verified&&(isProvisional(r.speaker)||generic.test(r.speaker)))add(r.row,reason('speaker','דובר ללא זיהוי ודאי',r.speaker));
    const ov=overlap.get(r.row)||overlapMark(r.text);
    if(ov)add(r.row,reason('overlap',ov.startsWith('near-')?'סמוך לסימון חפיפה':'דיבור חופף',ov.includes('unclear')?'מצוין גם קושי בפענוח':'סימון חפיפה אינו קביעה מי דיבר'));
    if(/\[\s*(?:לא ברור|לא נשמע|לא שומעים|inaudible|unintelligible)\s*\]/i.test(r.text))add(r.row,reason('unclear','סימון שלא פוענח'));
    for(const m of r.marks||[])add(r.row,reason('text',m.label,m.detail));
  }
  for(const e of evidence){
    if(!map.has(e.row))continue;
    const labels=[];
    if(e.conflict)labels.push('ראיות סותרות');
    if(e.ambiguous)labels.push('קולות דומים');
    if(e.quality)labels.push('קושי באיכות השמע');
    if(e.cluster)labels.push('קבוצה קולית זמנית');
    if(e.preferred)labels.push('הצעה: '+e.preferred);
    if(e.details?.length||labels.length)add(e.row,reason('voice',labels.join(' · ')||'רמזים לזיהוי דובר',(e.details||[]).join('\n')));
    if(e.hasTurns)add(e.row,reason('overlap','רמז לרצף או חילופי דוברים','יש לבדוק את חילופי הדוברים בהקלטה.'));
    if(e.cut)add(e.row,reason('overlap','הצעה להשלמת קטיעה',e.cut));
  }
  for(const m of learning){
    add(m.row,reason('learning','הצעת הקשר: '+m.wrong+' ← '+m.right,
      m.context+' · '+m.works+' עבודות תומכות · '+m.agree+'/'+m.attempts+' מופעים תואמים בבדיקה ללא העבודה הנבחנת'+
      (m.reverse?' · נמצא תיקון הפוך בהקשרים אחרים':'')+'\nיש להאזין ולאשר את הנוסח; אין שינוי אוטומטי.'));
  }
  const orphan=[];
  for(const c of changes){
    const r=reason('fidelity',riskLabels[c.kind]||'הבדל בין נוסחים',
      'מקור: '+(c.before||'—')+'\nנוכחי: '+(c.after||'—')+(c.risks?.length?'\nרגישות: '+c.risks.join(', '):'')+
      (c.approx?'\nהמיקום בפסקה סמוכה משוער.':''));
    if(map.has(c.row))add(c.row,r);else orphan.push({row:null,t:timeValue(c.t),end:null,estimated:true,reasons:[r],text:c.context||'',speaker:'',id:'missing-'+orphan.length});
  }
  const items=[...map.values()].filter(r=>r.reasons.length).map(r=>({...r,id:'p-'+r.row,t:timeValue(r.t),
    kinds:[...new Set(r.reasons.map(x=>x.kind))]})).concat(orphan.map(r=>({...r,kinds:['fidelity']})));
  return items.sort((a,b)=>(a.t??Infinity)-(b.t??Infinity)||(a.row??Infinity)-(b.row??Infinity));
}
export function reviewFilter(items,kind,statuses={},remaining=false){
  return items.filter(x=>(kind==='all'||x.kinds.includes(kind))&&(!remaining||!statuses[x.id]));
}
// אם התוכן או התווית השתנו, אין להשתמש בראיות או במיקום הישנים לאימות.
export function sameReviewRow(a,b){
  return !!a&&!!b&&['row','speaker','text','t','end','estimated','chk','unsure','verified','skip','marksKey'].every(k=>a[k]===b[k]);
}
