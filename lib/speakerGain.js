// עוצמה נפרדת לכל דובר: מכפיל שמע לפי שם הדובר, בטווח שבו עדיין שומעים טוב (חצי עד פי ארבעה)
export const GAIN_MIN=0.5,GAIN_MAX=4;
export const clampGain=v=>{v=+v;return isFinite(v)&&v>0?Math.max(GAIN_MIN,Math.min(GAIN_MAX,v)):1;};
export const gainOf=(map,name)=>(map&&name&&map[name]!=null)?clampGain(map[name]):1;
// מחזיר מפה חדשה; מכפיל 1 מוחק את הרשומה כדי שההגדרות יישארו נקיות
export function withGain(map,name,v){
  const m={...(map||{})};const g=clampGain(v);
  if(!name)return m;
  if(Math.abs(g-1)<0.01)delete m[name];else m[name]=+g.toFixed(2);
  return m;
}
