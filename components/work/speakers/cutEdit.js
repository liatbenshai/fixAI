import {terminalCut} from '../../../lib/speakerV2/cutFormat.js';

// משנים רק צומת טקסט קיים אחד. אין החלפת innerHTML, אין שינוי שם/אימות,
// ואין נגיעה בסימונים או בנקודות זמן שכבר קיימים.
export function planCutEdit(p,suggestion){
  if(!p||!suggestion)return null;
  const doc=p.ownerDocument,walker=doc.createTreeWalker(p,4);let last=null;
  for(let n=walker.nextNode();n;n=walker.nextNode())if(n.data.trim())last=n;
  if(!last||last.parentElement?.closest('b.sp,span.tm,mark'))return null;
  const old=last.data,cut=terminalCut(old);
  if(!cut||cut.from!==suggestion.from)return null;
  const target=String(suggestion.to||'').slice(0,-1);
  if(!/^[א-ת]+,$/.test(suggestion.to)||!target.startsWith(cut.stem)||target.length>cut.stem.length+1)return null;
  return {node:last,old,at:cut.at,from:cut.from,to:suggestion.to};
}
export function applyCutEdit(edit){
  if(!edit?.node.parentNode||edit.node.data!==edit.old)return false;
  const {node,old,at,from,to}=edit,doc=node.ownerDocument,frag=doc.createDocumentFragment(),mark=doc.createElement('mark');
  mark.className='spf';mark.title='השלמת קטיעה שאושרה: '+from;mark.dataset.cutFrom=from;mark.textContent=to;
  frag.append(doc.createTextNode(old.slice(0,at)),mark,doc.createTextNode(old.slice(at+from.length)));
  node.parentNode.replaceChild(frag,node);
  return true;
}
