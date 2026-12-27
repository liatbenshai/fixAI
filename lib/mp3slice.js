// מיקום בקובץ mp3 לפי זמן, בלי לפענח אותו. מתאים רק לקובץ בקצב קבוע (CBR), שבו הזמן הוא בייטים חלקי קצב.
// מאפשר לחתוך קטע של חצי שעה מהקלטה של שש שעות ולפענח רק אותו.
const BR1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
const BR2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
const SR={3:[44100,48000,32000],2:[22050,24000,16000],0:[11025,12000,8000]};
// bytes = תחילת הקובץ (כמה עשרות KB מספיקים). מחזיר {ok,why,vbr,dataStart,bytesPerSec}
export function mp3Info(u){
  let p=0;
  if(u[0]===0x49&&u[1]===0x44&&u[2]===0x33){p=10+((u[6]&127)<<21|(u[7]&127)<<14|(u[8]&127)<<7|(u[9]&127))+((u[5]&16)?10:0);}
  while(p<u.length-4&&!(u[p]===0xff&&(u[p+1]&0xe0)===0xe0&&((u[p+1]>>1)&3)===1&&((u[p+2]>>4)&15)!==15&&((u[p+2]>>2)&3)!==3))p++;
  if(p>=u.length-4)return {ok:false,why:'לא נמצאה מסגרת mp3'};
  const ver=(u[p+1]>>3)&3,bi=(u[p+2]>>4)&15,si=(u[p+2]>>2)&3;
  const v1=ver===3,br=(v1?BR1:BR2)[bi]*1000,sr=(SR[ver]||[])[si];
  if(!br||!sr)return {ok:false,why:'מסגרת לא תקינה'};
  const side=v1?((u[p+3]>>6)===3?17:32):((u[p+3]>>6)===3?9:17);
  const tag=String.fromCharCode(...u.subarray(p+4+side,p+8+side));
  if(tag==='Xing'||tag==='VBRI'||String.fromCharCode(...u.subarray(p+36,p+40))==='VBRI')return {ok:false,vbr:true,why:'קובץ בקצב משתנה (VBR)'};
  return {ok:true,vbr:false,dataStart:p,bytesPerSec:br/8};
}
export const byteAt=(info,t)=>Math.floor(info.dataStart+Math.max(0,t)*info.bytesPerSec);
