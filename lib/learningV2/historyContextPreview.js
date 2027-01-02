// סימולציה מקומית בלבד: כל החלופות מוצגות, הטקסט אינו משתנה ולא נכתב למסד.
import {norm,ctxMatch} from '../learn.js';
import {isCutToken} from '../speakerV2/cutFormat.js';

export function previewHistoryContexts(text,rows){
  const found=[];
  for(const [lineNo,line] of String(text||'').split(/\r?\n/).entries()){
    const words=line.split(/\s+/).map(raw=>({word:norm(raw),cut:isCutToken(raw)})).filter(x=>x.word);
    const T=words.map(x=>x.word);
    for(let i=0;i<T.length;i++)for(const r of rows){
      const wrong=r.wrong.split(' '),n=wrong.length;
      if(!wrong.every((w,j)=>w===T[i+j]&&!words[i+j]?.cut))continue;
      // אין משתמשים במילה קטועה כחלק מההקשר; הניתוח נשאר בגבולות אותה שורה.
      const before=[],after=[];
      for(let j=i-1;j>=Math.max(0,i-3)&&!words[j].cut;j--)before.unshift(T[j]);
      for(let j=i+n;j<Math.min(T.length,i+n+3)&&!words[j].cut;j++)after.push(T[j]);
      const contexts=r.contexts.filter(c=>c.works>=2&&ctxMatch(c.key,before,after));
      if(contexts.length)found.push({line:lineNo+1,index:i,wrong:r.wrong,right:r.right,contexts,reverse:r.reverse||0});
    }
  }
  return found;
}
