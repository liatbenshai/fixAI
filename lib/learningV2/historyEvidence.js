// השוואה היסטורית בלבד: ראיות, לא אישור לכתיבה או שינוי של כלל.
import {learnFromPair,ruleKey,ctxLabel} from '../learn.js';
import {isWord} from '../hebDict.js';
import {recordContextSample,replayContext,competingContexts,alternativeCount} from './contextReplay.js';

export function collectHistoryCandidates(agg,pair){
  const L=learnFromPair(pair.baseline,pair.final);
  for(const c of L.candidates){
    const key=ruleKey(c.wrong,c.right);
    const o=agg.get(key)||{wrong:c.wrong,right:c.right,count:0,works:0,contexts:new Set(),example:c.examples[0]||''};
    o.count+=c.count;o.works++;
    Object.keys(c.ctx||{}).forEach(k=>o.contexts.add(k));
    agg.set(key,o);
  }
}
export function selectHistoryCandidates(agg,rules,limit=150){
  const saved=new Map(rules.map(r=>[ruleKey(r.wrong,r.right),r]));
  const recurring=[...agg.entries()].filter(([,x])=>x.works>=2)
    .sort((a,b)=>b[1].works-a[1].works||b[1].count-a[1].count);
  const rows=recurring.slice(0,limit).map(([key,x])=>({
    key,wrong:x.wrong,right:x.right,works:x.works,fixed:0,kept:0,keptWorks:0,
    reverse:agg.get(ruleKey(x.right,x.wrong))?.works||0,
    saved:saved.get(key)?.mode||null,example:x.example,
    contexts:Object.fromEntries([...x.contexts].map(k=>[k,{fixed:0,kept:0,works:0}])),
    evidence:[]
  }));
  return {rows,total:recurring.length};
}
export function historyTrackingRules(rows){
  return rows.map(r=>({wrong:r.wrong,right:r.right,source:'history',contexts:r.contexts}));
}
export function countHistoryEvidence(rows,pair,tracking){
  const L=learnFromPair(pair.baseline,pair.final,tracking);
  const competing=competingContexts(L.candidates);
  for(const r of rows){
    const fixed=L.fixed[r.key]||0,kept=L.kept[r.key]||0;
    r.fixed+=fixed;r.kept+=kept;if(kept)r.keptWorks++;
    if(fixed&&r.evidence.length<5)r.evidence.push({name:pair.name,fixed,kept});
    for(const [k,c] of Object.entries(r.contexts)){
      const f=L.ctxFixed[r.key]?.[k]||0;
      recordContextSample(c,f,L.ctxKept[r.key]?.[k]||0,alternativeCount(competing,r,k));
    }
  }
}
export function finishHistoryEvidence(rows){
  return rows.map(r=>({...r,
    // גם כשמילה חסרה מהמילון, אין הוכחה שהיא שגויה (למשל שם פרטי).
    validWord:isWord(r.wrong)===true,
    contexts:Object.entries(r.contexts).filter(([,c])=>c.works>=2)
      .sort((a,b)=>b[1].works-a[1].works||Number(b[0].startsWith('c:'))-Number(a[0].startsWith('c:'))||a[1].kept-b[1].kept)
      .slice(0,8).map(([key,c])=>({key,label:ctxLabel(key),fixed:c.fixed,kept:c.kept,other:c.other||0,works:c.works,replay:replayContext(c)}))
  }));
}
