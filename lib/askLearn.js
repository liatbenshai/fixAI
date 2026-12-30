'use client';
/* גשר בין הלמידה לחלון האישור. החלון (LearnReviewHost) נרשם כאן, והלמידה מבקשת ממנו אישור.
   בלי חלון רשום (בדיקות, כלים) מחזיר undefined, וזה אומר ללמוד הכול כרגיל. */
let host=null;
export function registerLearnHost(fn){host=fn;return()=>{if(host===fn)host=null;};}
export const askLearn=prop=>host?host(prop):Promise.resolve(undefined);
