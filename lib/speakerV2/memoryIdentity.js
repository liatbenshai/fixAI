import {parseFull,shortOf} from '../names.js';
import {words} from './identity.js';

const k=s=>words(s).join(' ');
const roles=/^(?:דובר(?:ת)?|speaker|יושב(?:ת)? ראש|יור|יועצ(?:ת|ת משפטית)?|יועץ|מנהל(?:ת)?|ראש|חבר(?:ת)?|מזכיר(?:ה)?|שופט(?:ת)?|עד(?:ה)?|תובע(?:ת)?|נתבע(?:ת)?|עורכ(?:ת)?|עורך|נציג(?:ה)?|מרואיינ(?:ת)?|מראיינ(?:ת)?|מנכל(?:ית)?|לקוח(?:ה)?|אבא|אמא)(?:\s|$)/i;
export function personalName(full){
  const p=parseFull(full);
  if(!p?.first||!p.last||/[.״"׳'\d]/.test(p.first)||p.first.length<2)return null;
  const name=[p.first,p.last].join(' ').trim(),key=k(name);
  if(roles.test(key)||words(name).length<2||words(name).some(w=>!/^\p{L}{2,}$/u.test(w)))return null;
  return {key,name};
}
export function clientScope(folder){
  return typeof folder?.id==='string'&&folder.id.trim()?folder.id:null;
}
// זהות אישית דורשת שם מלא ממטא-דאטה, לא כותרת תפקיד או תווית קצרה.
export function memoryIdentities(roster,client=[]){
  const labels=new Map(),keys=new Map();
  for(const p of roster){
    if(!p.name)continue;
    const linked=client.filter(c=>[c.name,c.label,c.full,shortOf(c.full),c.role].some(a=>a&&k(a)===k(p.name)));
    const candidates=[personalName(p.full),...linked.map(c=>personalName(c.full||c.name))].filter(Boolean);
    const unique=new Map(candidates.map(x=>[x.key,x]));
    if(unique.size!==1||linked.length>1||roster.filter(r=>r.name===p.name).length!==1)continue;
    const x=[...unique.values()][0];
    labels.set(p.name,{...x,label:p.name});keys.set(x.key,(keys.get(x.key)||0)+1);
  }
  return [...labels.values()].filter(x=>keys.get(x.key)===1);
}
