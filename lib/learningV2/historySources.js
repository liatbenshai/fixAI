// מקור ראיות אחד לכל שם עבודה: תמליל גמור עדיף על צילום מצב של למידה.
// אין מזהה מקשר ל-jobs היסטוריים; זיהוי לפי שם שמרני ולא הוכחה לזהות הקלטה.
export const historyNameKey=s=>String(s||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const hasText=s=>typeof s==='string'&&!!s.trim();
export function selectHistoryPairs(works,jobs){
  const groups=new Map();
  const stats={works:works.length,jobs:jobs.length,missing:0,incremental:0,unnamed:0,duplicates:0};
  function include(row,source){
    if(!hasText(row.baseline)||!hasText(row.final)){stats.missing++;return;}
    const key=historyNameKey(row.name);
    if(!key){stats.unnamed++;return;}
    const next={id:row.id,name:row.name,source,baseline:row.baseline,final:row.final,date:row.updated_at||row.created_at||''};
    const prev=groups.get(key);
    if(prev){
      stats.duplicates++;
      if(prev.source==='work'&&source!=='work')return;
      if(prev.source===source&&prev.date>=next.date)return;
    }
    groups.set(key,next);
  }
  for(const w of works)if(w.status==='done')include(w,'work');
  for(const j of jobs){
    if(j.kind!=='edit'&&j.kind!=='pair')continue;
    if(j.incremental===true||j.incremental==='true'||j.summary?.incremental===true||j.summary?.incremental==='true'){stats.incremental++;continue;}
    include(j,'job');
  }
  // אותו נוסח בסיס תחת שני שמות לא נחשב לשתי ראיות עצמאיות.
  const baselines=new Set(),pairs=[];
  for(const p of [...groups.values()].sort((a,b)=>(a.source==='work'?0:1)-(b.source==='work'?0:1)||b.date.localeCompare(a.date))){
    const key=p.baseline.trim().replace(/\s+/g,' ');
    if(baselines.has(key)){stats.duplicates++;continue;}
    baselines.add(key);pairs.push(p);
  }
  return {pairs,stats,sourceNames:[...groups.keys()],sourceIds:works.filter(w=>w.status==='done'&&hasText(w.baseline)&&hasText(w.final)).map(w=>String(w.id))};
}
