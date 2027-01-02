// כל בדיקה מחדש מבטלת הצעה אם משהו ממקורות הראיה השתנה.
export function sameLine(a,b){
  return !!a&&!!b&&['speaker','t','text','ver','man','chk','overlap'].every(k=>a[k]===b[k]);
}
export function canApplyProposal(before,after){
  return sameLine(before,after)&&before.ver!==true&&after.ver!==true;
}
export function sameVerifiedSnapshot(before,after){
  if(before.length!==after.length)return false;
  return before.every((s,i)=>s.ver!==true&&after[i]?.ver!==true||sameLine(s,after[i]));
}
