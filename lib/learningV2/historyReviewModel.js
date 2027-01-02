// מודל מקומי לסבב הנוכחי בלבד. אינו כלל למידה ואינו מבצע החלפות.
import {historyNameKey} from './historySources.js';

const supported=c=>{
  const [before,after]=c.key?.startsWith('c:')?c.key.slice(2).split('|'):[];
  const p=c.replay;
  return !!(before?.trim()&&after?.trim()&&c.works>=3&&c.fixed>=3&&!c.kept&&!c.other&&
    p?.status==='supported'&&p.works>=3&&p.agree>=3&&p.attempts===p.agree&&p.disagree===0);
};
const hebrew=s=>typeof s==='string'&&/^[א-ת"'׳״]+(?: [א-ת"'׳״]+){0,2}$/.test(s);
export function buildHistoryReviewModel(result){
  if(!result)return null;
  const rows=(result.rows||[]).filter(r=>r.saved!=='off'&&hebrew(r.wrong)&&hebrew(r.right)&&r.wrong!==r.right)
    .map(r=>({wrong:r.wrong,right:r.right,reverse:r.reverse||0,contexts:r.contexts.filter(supported)
      .map(c=>({key:c.key,label:c.label,fixed:c.fixed,works:c.works,replay:{...c.replay}}))}))
    .filter(r=>r.contexts.length);
  return {rows,count:rows.reduce((n,r)=>n+r.contexts.length,0),compared:result.stats.compared,
    sourceIds:result.sourceIds||[],sourceNames:result.sourceNames||[]};
}
export function historyReviewAvailable(model,{workId,workName}={}){
  if(!model?.count)return 'inactive';
  if((workId!=null&&model.sourceIds.includes(String(workId)))||
     (workName&&model.sourceNames.includes(historyNameKey(workName))))return 'source';
  return 'active';
}
