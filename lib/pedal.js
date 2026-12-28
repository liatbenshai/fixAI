'use client';
/* פדל Infinity (ודומים) דרך WebHID, שעובד בכרום וב-Edge.
   הפדל שולח מספר שבו כל רגל היא ביט: 1, 2, 4. בהגדרות רואים איזו רגל נלחצה ומשייכים לה פעולה.
   אם תוכנה אחרת במחשב תופסת את הפדל, צריך לסגור אותה בזמן העבודה כאן. */

export const INFINITY_VENDOR=0x05f3;
export const pedalSupported=()=>typeof navigator!=='undefined'&&'hid' in navigator;

let device=null,prev=0;
const listeners=new Set();   // fn({type:'down'|'up', bit})
const statusL=new Set();     // fn(status)
let status={connected:false,name:''};
const setStatus=s=>{status=s;statusL.forEach(f=>f(s));};

export const onPedal=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};
export const onPedalStatus=fn=>{statusL.add(fn);fn(status);return ()=>statusL.delete(fn);};
export const pedalStatus=()=>status;

function onReport(e){
  const d=e.data;let v=0;
  for(let i=0;i<Math.min(d.byteLength,2);i++)v|=d.getUint8(i)<<(8*i);
  const changed=v^prev;
  for(let bit=1;bit<=0x8000;bit<<=1){
    if(!(changed&bit))continue;
    const type=(v&bit)?'down':'up';
    listeners.forEach(f=>f({type,bit}));
  }
  prev=v;
}

async function attach(d){
  if(device===d&&d.opened)return true;
  try{
    if(!d.opened)await d.open();
    if(device&&device!==d)device.removeEventListener('inputreport',onReport);
    device=d;prev=0;
    d.addEventListener('inputreport',onReport);
    setStatus({connected:true,name:d.productName||'פדל'});
    return true;
  }catch(e){setStatus({connected:false,name:'',error:e.message});return false;}
}

// חיבור בפעם הראשונה: הדפדפן מציג רשימה לבחירה. any=true מציג כל התקן, לפדלים של חברות אחרות
export async function connectPedal(any=false){
  if(!pedalSupported())throw new Error('הדפדפן הזה לא תומך בחיבור פדל. צריך כרום או Edge.');
  const ds=await navigator.hid.requestDevice({filters:any?[]:[{vendorId:INFINITY_VENDOR}]});
  if(!ds.length)return false;
  return attach(ds[0]);
}

// חיבור אוטומטי לפדל שכבר אושר פעם אחת
export async function autoConnectPedal(){
  if(!pedalSupported()||(device&&device.opened))return;
  try{
    const ds=await navigator.hid.getDevices();
    const d=ds.find(x=>x.vendorId===INFINITY_VENDOR)||ds[0];
    if(d)await attach(d);
  }catch(e){}
}

if(typeof navigator!=='undefined'&&navigator.hid){
  navigator.hid.addEventListener('disconnect',e=>{if(e.device===device){device=null;setStatus({connected:false,name:''});}});
  navigator.hid.addEventListener('connect',()=>autoConnectPedal());
}

// ברירות המחדל לנגן ולפדל. רגל שמאל קדימה, אמצע הפעלה ועצירה, ימין אחורה
export const DEFAULT_PLAYER={
  zoom:100,focusShow:{},
  pedalMap:{1:'fwd',2:'play',4:'back'},
  playMode:'toggle',      // toggle: לחיצה מפעילה ועוצרת | hold: מתנגן כל עוד הרגל לחוצה
  backOnPause:1.5,        // כמה שניות חוזרים אחורה בכל עצירה
  pedalStep:3,            // כמה שניות קופצת רגל קדימה/אחורה בכל לחיצה
  repeatMs:400,           // רגל לחוצה ממשיכה לקפוץ כל כך הרבה מילישניות
  keys:{play:'F4',back:'F2',fwd:'F3'},
  autoScroll:true,
  wordHi:true,            // הדגשת המילה (3 מילים) שמושמעת עכשיו, בלי לשנות את הטקסט
  focusLine:40,           // קו הכתיבה: באחוזים מגובה המסך. 0 = כבוי
  rate:1
};
export const ACTIONS=[['play','הפעלה ועצירה'],['back','אחורה'],['fwd','קדימה'],['none','כלום']];
export const PEDAL_NAMES={1:'רגל 1 (בדרך כלל שמאל)',2:'רגל 2 (בדרך כלל אמצע)',4:'רגל 3 (בדרך כלל ימין)'};
