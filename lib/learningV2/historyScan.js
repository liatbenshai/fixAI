import {compareFlat} from '../fidelityV2/compare.js';
import {selectHistoryPairs} from './historySources.js';
import {collectHistoryCandidates,selectHistoryCandidates,historyTrackingRules,countHistoryEvidence,finishHistoryEvidence} from './historyEvidence.js';

export async function scanHistory({works,jobs,rules=[],progress=()=>{},cancelled=()=>false,yieldControl=()=>Promise.resolve()}){
  const {pairs,stats,sourceIds,sourceNames}=selectHistoryPairs(works,jobs);
  const agg=new Map();
  const fidelity={missing:0,added:0,replaced:0,sensitive:0,groups:0};
  for(let i=0;i<pairs.length;i++){
    if(cancelled())return null;
    collectHistoryCandidates(agg,pairs[i]);
    const diff=compareFlat(pairs[i].baseline,pairs[i].final).totals;
    for(const key of Object.keys(fidelity))fidelity[key]+=diff[key];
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
  return {fidelity,sourceIds,sourceNames,stats:{...stats,compared:pairs.length,fromWorks:pairs.filter(p=>p.source==='work').length,totalPatterns:total},rows:finishHistoryEvidence(rows)};
}
