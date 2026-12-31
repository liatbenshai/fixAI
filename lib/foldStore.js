// מצב הפתיחה של כרטיסי הצד במסך העבודה (נשמר במחשב). משותף לכרטיס עצמו ולכפתורים בראש המסך.
import {useSyncExternalStore} from 'react';
const cache={};
const subs=new Set();
export const FOLD_DEF={sections:true,speakers:true,finish:true};
const key=id=>'fixai.fold.'+id;
export function getFold(id,def=!!FOLD_DEF[id]){
  if(id in cache)return cache[id];
  try{const v=localStorage.getItem(key(id));if(v!=null){cache[id]=v==='1';return cache[id];}}catch(e){}
  return def;
}
export function setFold(id,on){
  cache[id]=!!on;
  try{localStorage.setItem(key(id),on?'1':'0');}catch(e){}
  subs.forEach(f=>f());
}
export function toggleFold(id,def){setFold(id,!getFold(id,def));}
const subscribe=f=>{subs.add(f);return()=>subs.delete(f);};
export function useFold(id,def=!!FOLD_DEF[id]){
  const open=useSyncExternalStore(subscribe,()=>getFold(id,def),()=>def);
  return [open,()=>toggleFold(id,def)];
}
