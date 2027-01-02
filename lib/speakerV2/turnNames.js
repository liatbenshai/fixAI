import {parseFull} from '../names.js';
import {words} from './identity.js';
import {personalName} from './memoryIdentity.js';

const key=s=>words(s).join(' ');
// שמות פרטיים מותרים רק ברמזי שיח, ורק כשיש יעד יחיד.
export function turnNames(id,roster,client=[]){
  const map=new Map();
  function add(alias,name){
    const k=key(alias);if(!k)return;
    if(!map.has(k))map.set(k,new Set());
    map.get(k).add(name||null);
  }
  for(const alias of id.aliases)add(alias,id.resolve(alias));
  for(const p of [...roster,...client]){
    const full=p.full||p.name;
    if(!personalName(full))continue;
    const first=parseFull(full)?.first;
    const targets=new Set([p.full,p.name,p.label].map(n=>n&&id.resolve(n)).filter(Boolean));
    add(first,targets.size===1?[...targets][0]:null);
  }
  return {aliases:[...map.keys()].sort((a,b)=>b.length-a.length),resolve:s=>{
    const names=map.get(key(s));return names?.size===1?[...names][0]:null;
  }};
}
