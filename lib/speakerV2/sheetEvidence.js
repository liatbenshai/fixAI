import {words} from './identity.js';
const MIN=4,MAX=8,OFFSETS=2;
// דף מקליט הוא רמז: רצף מילים מדויק וייחודי בלבד, לא התאמה עמומה או לפי סדר בלבד.
export function sheetEvidence(lines,sheet,id){
  const index=new Map(),out=new Map();
  for(const [i,line] of lines.entries()){
    const w=words(line.text);
    for(let start=0;start<=OFFSETS;start++)for(let len=MIN;len<=MAX&&start+len<=w.length;len++){
      const k=w.slice(start,start+len).join(' ');
      if(!index.has(k))index.set(k,new Set());
      index.get(k).add(i);
    }
  }
  for(const [row,r] of (Array.isArray(sheet?.rows)?sheet.rows:[]).entries()){
    const k=words(r.words).slice(0,MAX).join(' ');
    if(k.split(' ').length<MIN||!r.name)continue;
    const matches=index.get(k);
    if(matches?.size!==1)continue;
    const i=[...matches][0];
    if(!out.has(i))out.set(i,[]);
    out.get(i).push({source:'sheet',name:id.resolve(r.name),observed:r.name,reason:'מילים ראשונות תואמות באופן ייחודי',
      text:String(r.words).slice(0,160),row:row+1,recorderUnsure:r.sure===false});
  }
  return out;
}
