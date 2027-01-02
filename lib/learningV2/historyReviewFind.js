// רק הצעות מבוססות הקשר בשורת הדיבור הנוכחית; לא עורכים את התמליל.
import {norm,ctxMatch,ruleKey} from '../learn.js';
import {isCutToken} from '../speakerV2/cutFormat.js';
import {historyReviewAvailable} from './historyReviewModel.js';

function wordsOf(text){
  return String(text||'').split(/\s+/).map(raw=>({word:norm(raw),cut:isCutToken(raw)||/^[א-ת]+[-–—]{1,3},?$/.test(raw)})).filter(x=>x.word);
}
// לא מעבירים הקשר בין משפטים או מעבר להערות מתמללת (גם אם אין רווח סביבן).
const segments=text=>String(text||'').split(/\[[^\]]*(?:\]|$)|\([^)]*(?:\)|$)|[.!?…]+(?:\s+|$)|\r?\n/);
function permitted(rule,before,after,wrong,settings){
  if((settings.okWords||[]).includes(wrong))return false;
  if((settings.okCtx||[]).some(x=>x.w===wrong&&x.k&&ctxMatch(x.k,before,after)))return false;
  if(rule?.mode==='off')return false;
  return !Object.entries(rule?.contexts||{}).some(([key,c])=>c.mode==='off'&&ctxMatch(key,before,after));
}
export function historyReviewFind(rows,model,{workId,workName,rules=[],settings={}}={}){
  const status=historyReviewAvailable(model,{workId,workName});
  if(status!=='active')return {status,findings:[]};
  const saved=new Map(rules.map(r=>[ruleKey(r.wrong,r.right),r]));
  const index=new Map();
  for(const r of model.rows){
    const parts=r.wrong.split(' '),first=parts[0],rule=saved.get(ruleKey(r.wrong,r.right));
    if(rule?.mode==='off')continue;
    if(!index.has(first))index.set(first,[]);
    index.get(first).push({r,parts,rule});
  }
  const findings=[];
  for(const row of rows){
    if(row.skip)continue;
    const used=new Set();
    for(const segment of segments(row.text)){
      const words=wordsOf(segment);
      for(let i=0;i<words.length;i++){
        for(const {r,parts,rule} of index.get(words[i].word)||[]){
          if(!parts.every((p,j)=>words[i+j]?.word===p&&!words[i+j].cut))continue;
          const before=[],after=[];
          for(let j=i-1;j>=Math.max(0,i-3)&&!words[j].cut;j--)before.unshift(words[j].word);
          for(let j=i+parts.length;j<Math.min(words.length,i+parts.length+3)&&!words[j].cut;j++)after.push(words[j].word);
          if(!permitted(rule,before,after,r.wrong,settings))continue;
          const contexts=r.contexts.filter(c=>ctxMatch(c.key,before,after));
          for(const c of contexts){
            const key=ruleKey(r.wrong,r.right)+'|'+c.key;
            if(used.has(key))continue;
            used.add(key);
            findings.push({row:row.row,wrong:r.wrong,right:r.right,context:c.label,works:c.works,
              agree:c.replay.agree,attempts:c.replay.attempts,reverse:r.reverse});
          }
        }
      }
    }
  }
  return {status,findings};
}
