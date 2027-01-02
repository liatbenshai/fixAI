// שינוי שיוך ההקלטה בלבד; לא משנים תמליל, דוברים, סימוני זמן או קובץ במחשב.
const clock=duration=>{
  const t=Math.floor(duration);
  return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(n=>String(n).padStart(2,'0')).join(':');
};

export function recordingMeta(meta,file,duration){
  const next={...(meta||{})};
  for(const key of ['audioName','audioSize','duration','fLen'])delete next[key];
  if(file){
    next.audioName=file.name;
    next.audioSize=file.size;
    if(Number.isFinite(duration)&&duration>=0){
      next.duration=duration;
      next.fLen=clock(duration);
    }
  }
  return next;
}

// שינוי הקובץ הראשי כאשר יש ציר זמן מורכב מצריך התאמת זמנים מפורשת.
export function recordingEditBlocked(meta){
  return !!(meta?.parts?.length||meta?.backups?.length);
}
