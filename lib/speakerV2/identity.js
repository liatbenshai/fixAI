import {parseFull} from '../names.js';
// התאמה מדויקת בלבד לרשימת הדוברים בעבודה. שם דו-משמעי אינו זיהוי.
export const words=s=>String(s||'').normalize('NFC').replace(/[\u0591-\u05c7]/g,c=>/[\u05be\u05c0\u05c3\u05c6]/.test(c)?' ': '').replace(/["׳״']/g,'').replace(/[^א-תa-zA-Z0-9]+/g,' ').trim().toLowerCase().split(/\s+/).filter(Boolean);
const key=s=>words(s).join(' ');
const plainFull=full=>{const p=parseFull(full);return p?.first?.length>=2&&!p.first.includes('.')&&p.last?[p.first,p.last].join(' '):'';};
const fields=p=>[p.name,p.label,p.full,p.role,plainFull(p.full)].filter(Boolean);
export function identities(roster,client=[]){
  const names=[...new Set(roster.map(p=>p.name).filter(Boolean))];
  const aliases=new Map(),roles=new Map();
  function add(map,alias,name){
    const k=key(alias);if(!k)return;
    if(!map.has(k))map.set(k,new Set());
    map.get(k).add(name);
  }
  for(const p of roster)for(const a of fields(p))add(aliases,a,p.name);
  // קישור מטא-דאטה רק אם תווית הדובר ניתנת למיפוי חד-משמעי.
  const mapped=client.map(p=>{
    const matches=names.filter(n=>fields(p).some(a=>key(a)===key(n)));
    return {p,matches};
  });
  const counts=new Map();
  for(const {matches} of mapped)if(matches.length===1)counts.set(matches[0],(counts.get(matches[0])||0)+1);
  const unique=m=>m.length===1&&counts.get(m[0])===1;
  for(const {p,matches} of mapped)if(unique(matches)){
    for(const a of fields(p))add(aliases,a,matches[0]);
    if(p.role)add(roles,p.role,matches[0]);
  }
  // אפילו כאשר אדם נוסף לא מופיע בתמליל: אין להכריע בשם או בתפקיד המשותף לשניהם.
  for(const {p,matches} of mapped)if(!unique(matches)){
    for(const a of fields(p))add(aliases,a,null);
    if(p.role)add(roles,p.role,null);
  }
  for(const p of roster)if(p.role)add(roles,p.role,p.name);
  const resolve=(m,s)=>{const hits=m.get(key(s));return hits?.size===1?[...hits][0]:null;};
  return {resolve:s=>resolve(aliases,s),aliases:[...aliases.keys()],roles:[...roles.keys()],resolveRole:s=>resolve(roles,s)};
}
