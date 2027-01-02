import {selectHistoryPairs} from './historySources.js';
import {collectHistoryCandidates,selectHistoryCandidates,historyTrackingRules,countHistoryEvidence,finishHistoryEvidence} from './historyEvidence.js';

export async function scanHistory({works,jobs,rules=[],progress=()=>{},cancelled=()=>false,yieldControl=()=>Promise.resolve()}){
  const {pairs,stats}=selectHistoryPairs(works,jobs);
  const agg=new Map();
  for(let i=0;i<pairs.length;i++){
    if(cancelled())return null;
    collectHistoryCandidates(agg,pairs[i]);
    progress('חילוץ תיקונים',i+1,pairs.length);
    await yieldControl();
  }
  const {rows,total}=selectHistoryCandidates(agg,rules);
  const tracking=historyTrackingRules(rows);
  if(rows.length)for(let i=0;i<pairs.length;i++){
    if(cancelled())return null;
    countHistoryEvidence(rows,pairs[i],tracking);
    progress('בדיקת הקשרים ומקרים ללא תיקון',i+1,pairs.length);
    await yieldControl();
  }
  if(cancelled())return null;
  return {stats:{...stats,compared:pairs.length,fromWorks:pairs.filter(p=>p.source==='work').length,totalPatterns:total},rows:finishHistoryEvidence(rows)};
}
