// מקף צמוד למילה מסמן קטיעה; מקף נפרד מסמן גבול אחרי מילה שלמה.
// אין להסיק השלמה לפי מילון בלבד.
export function terminalCut(text){
  const m=String(text||'').match(/(?:^|\s)([א-ת]+)-,(?=\s*$)/);
  if(!m)return null;
  return {stem:m[1],from:m[1]+'-,',at:m.index+m[0].length-m[1].length-2};
}
export function normalizeInterruptedEnding(text){
  if(terminalCut(text))return text;
  return text
    .replace(/([א-ת])\s+[-–—]{1,3}[ \t]*,?\s*$/,'$1,')
    .replace(/([א-ת])[-–—]{1,3}[ \t]*,?\s*$/,'$1-,');
}
// לא שולחים את הקטיעה עצמה למנגנון השלמת מילים אוטומטי.
export function withoutTerminalCut(text,transform){
  const cut=terminalCut(text);
  if(!cut)return transform(text);
  const prefix=text.slice(0,cut.at),space=prefix.match(/\s*$/)[0];
  if(!prefix.trim())return text;
  return transform(prefix).trimEnd()+space+text.slice(cut.at);
}
// שומרים על סימון קטיעה מפורש גם כשהכללים הקבועים רצים על הטקסט הגולמי.
export function outsideExplicitCuts(text,transform){
  const re=/(?:^|\s)([א-ת]+(?:-,|[-–—]{1,3},?(?=[ \t]*(?:\r?\n|$))))(?=\s|$|[\[(])/g;
  let at=0,result='';
  for(const m of text.matchAll(re)){
    const i=m.index+m[0].length-m[1].length;
    result+=transform(text.slice(at,i))+m[1];at=i+m[1].length;
  }
  return result+transform(text.slice(at));
}
export const isCutToken=t=>/^[א-ת]+-,$/.test(t);
