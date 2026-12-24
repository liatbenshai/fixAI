// "רק דובר זה": שומעים דובר אחד בלבד. אפשר לדלג על כל השאר, או רק להנמיך אותם.
// ההפרדה נעשית לפי חותמות הזמן של הפסקאות. קולות שמדברים בו־זמנית לא ניתנים להפרדה בדפדפן.
export const DUCK=0.12;                       // כמה שומעים את האחרים במצב "הנמכה"
export const SOLO_MODES=[['skip','דלג על האחרים'],['duck','הנמך את האחרים']];
export const soloModeOk=m=>m==='duck'?'duck':'skip';

// מכפיל עוצמה לפי מצב הרצועה: בהנמכה, כל מי שאינו הדובר הנבחר נשמע חלש
export function soloFactor(solo,nowName){
  if(!solo||!solo.name||soloModeOk(solo.mode)!=='duck')return 1;
  return nowName===solo.name?1:DUCK;
}
// הפסקה הבאה שבה מתחיל תור חדש של הדובר: אחרי הפסקה הנוכחית, והקודמת לה לא של אותו דובר.
// אם עכשיו מדבר מישהו אחר, זו פשוט הפסקה הבאה של הדובר. מחזיר -1 כשאין
export function nextTurn(spks,cur,name){
  if(!name)return -1;
  for(let i=Math.max(0,cur+1);i<spks.length;i++)if(spks[i]===name&&(i===0||spks[i-1]!==name))return i;
  return -1;
}
export function prevTurn(spks,cur,name){
  if(!name)return -1;
  let i=Math.min(cur,spks.length)-1;
  // אם אנחנו באמצע תור של הדובר, "קודם" מתחיל מתחילת התור הנוכחי
  if(spks[cur]===name)while(i>=0&&spks[i]===name)i--;
  for(;i>=0;i--)if(spks[i]===name&&(i===0||spks[i-1]!==name))return i;
  return -1;
}
// מה לעשות כשההשמעה נמצאת בפסקה cur והדובר הנבחר הוא solo: לדלג לפסקה, להפסיק, או להמשיך
export function soloAction(spks,cur,solo){
  if(!solo||!solo.name||soloModeOk(solo.mode)!=='skip'||cur<0||spks[cur]===solo.name)return {type:'play'};
  for(let i=cur+1;i<spks.length;i++)if(spks[i]===solo.name)return {type:'jump',index:i};
  return {type:'end'};
}
// כמה דוברים שונים יש, לפי סדר הופעתם
export const speakerNames=spks=>{const s=[];spks.forEach(n=>{if(n&&!s.includes(n))s.push(n);});return s;};
