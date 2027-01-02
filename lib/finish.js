'use client';
/* סיום עבודה והארכיון.
   עבודה שהסתיימה עוברת לארכיון, ונמחקת לבד אחרי 30 יום. לפני הסיום המערכת לומדת מהתיקונים,
   כך שמחיקה מהארכיון לא מוחקת שום דבר שנלמד (הזיכרון שמור בנפרד מהעבודות). */
import {getWork,updateWork,deleteWork} from './db.js';
import {readParas,learnEdits} from './doc.js';
import {foldersWithHabits} from './speakerLearn.js';

export const KEEP_DAYS=30;
export const doneAtOf=w=>(w.meta&&w.meta.doneAt)||w.updated_at;
export function purgeDate(w){const d=new Date(doneAtOf(w));d.setDate(d.getDate()+KEEP_DAYS);return d;}

// lr: {rules,settings,setSettings,refreshRules}
export async function finishWork(w,lr){
  const full=await getWork(w.id);
  const meta={...(full.meta||{})};
  let learned=full.learned_from,msg='';
  if(full.html){
    const d=document.createElement('div');d.innerHTML=full.html;
    const res=await learnEdits({rules:lr.rules,settings:lr.settings,baseline:full.baseline,learnedFrom:full.learned_from,
      paras:readParas(d),name:full.name,workId:full.id,raw:full.raw,snap:meta.spSnap});
    if(res.numStyles&&lr.setSettings)lr.setSettings(res.numStyles.patch);
    if(res.settingsPatch&&lr.setSettings)lr.setSettings(res.settingsPatch);
    if(!res.none){learned=res.learnedFrom;meta.lastLearn={at:new Date().toISOString(),msg:res.msg,items:(res.items||[]).slice(0,60)};if(lr.refreshRules)await lr.refreshRules();}
    msg=res.msg;
    // הרגלי הדיבור של כל דובר נשמרים בתיקייה של הלקוח, לזיהוי הדוברים בפעם הבאה
    try{const fl=foldersWithHabits(lr.settings,meta.folder,readParas(d));if(fl&&lr.setSettings)lr.setSettings({folders:fl});}catch(e){}
  }
  meta.doneAt=new Date().toISOString();
  const patch={status:'done',learned_from:learned,meta};
  await updateWork(w.id,patch);
  return {patch,msg};
}
export async function reopenWork(w){
  const meta={...(w.meta||{})};delete meta.doneAt;
  await updateWork(w.id,{status:'open',meta});
  return {status:'open',meta};
}
// עבודות שהסתיימו לפני יותר מ-30 יום נמחקות. מחזיר את המזהים שנמחקו
export async function purgeOld(works){
  const now=Date.now();
  const old=(works||[]).filter(w=>w.status==='done'&&purgeDate(w).getTime()<now);
  for(const w of old){try{await deleteWork(w.id);}catch(e){}}
  return old.map(w=>w.id);
}
