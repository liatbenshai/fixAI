'use client';
import {createClient} from '@supabase/supabase-js';
import {ruleKey,mergeContexts} from './learn.js';

let _sb=null;
export function sb(){
  if(!_sb)_sb=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return _sb;
}
async function uid(){const {data}=await sb().auth.getUser();return data.user&&data.user.id;}
const chk=({data,error})=>{if(error)throw new Error(error.message);return data;};

// אם עוד לא הורצה שורת העדכון של ההקשרים במסד, שומרים בלי הקשרים במקום להיכשל
async function upsertRules(rows){
  let res=await sb().from('rules').upsert(rows,{onConflict:'user_id,wrong,right'});
  if(res.error && /contexts/.test(res.error.message)){
    res=await sb().from('rules').upsert(rows.map(({contexts,...r})=>r),{onConflict:'user_id,wrong,right'});
  }
  chk(res);
}

export async function loadRules(){
  const all=[];
  for(let from=0;;from+=1000){
    const page=chk(await sb().from('rules').select('*').order('fixed',{ascending:false}).range(from,from+999));
    all.push(...page); if(page.length<1000)break;
  }
  return all;
}
export async function loadSettings(){
  const rows=chk(await sb().from('settings').select('data').limit(1));
  return rows[0]?rows[0].data:null;
}
export async function saveSettings(data){
  const user_id=await uid();
  chk(await sb().from('settings').upsert({user_id,data,updated_at:new Date().toISOString()}));
}
export async function updateRule(id,patch){
  chk(await sb().from('rules').update({...patch,updated_at:new Date().toISOString()}).eq('id',id));
}
export async function deleteRule(id){chk(await sb().from('rules').delete().eq('id',id));}
export async function deleteRules(ids){for(let i=0;i<ids.length;i+=100)chk(await sb().from('rules').delete().in('id',ids.slice(i,i+100)));}
export async function addRules(rows){
  const user_id=await uid();
  if(!rows.length)return;
  await upsertRules(rows.map(r=>({user_id,...r})));
}

// שמירת תוצאת למידה: מעדכן מונים של כללים קיימים ומוסיף חדשים
// accepted: רשימת המפתחות של תיקונים חדשים שנבחרו (null = כולם)
export async function saveLearning(rules,L,source,accepted=null){
  const user_id=await uid();
  const byKey=new Map(rules.map(r=>[ruleKey(r.wrong,r.right),r]));
  const rows=new Map();
  const now=new Date().toISOString();
  const touch=(k,r)=>{if(!rows.has(k))rows.set(k,{user_id,wrong:r.wrong,right:r.right,source:r.source,mode:r.mode||'learn',
    word:!!r.word,fixed:r.fixed||0,kept:r.kept||0,examples:r.examples||[],contexts:r.contexts||{},updated_at:now});return rows.get(k);};
  let confirmed=0,added=0;
  Object.entries(L.fixed).forEach(([k,n])=>{const r=byKey.get(k);if(r){touch(k,r).fixed+=n;confirmed+=n;}});
  Object.entries(L.kept).forEach(([k,n])=>{const r=byKey.get(k);if(r)touch(k,r).kept+=n;});
  // הקשרים של כללים קיימים
  new Set([...Object.keys(L.ctxFixed||{}),...Object.keys(L.ctxKept||{})]).forEach(k=>{
    const r=byKey.get(k);if(!r)return;
    const row=touch(k,r);row.contexts=mergeContexts(row.contexts,(L.ctxFixed||{})[k],(L.ctxKept||{})[k]);
  });
  L.candidates.forEach(c=>{
    const k=ruleKey(c.wrong,c.right);
    const ex=byKey.get(k);
    if(ex){const row=touch(k,ex);row.examples=[...c.examples,...(row.examples||[])].slice(0,5);return;}
    if(accepted && !accepted.has(k))return;
    added++;
    rows.set(k,{user_id,wrong:c.wrong,right:c.right,source,mode:'learn',word:false,
      fixed:c.count,kept:L.kept[k]||0,examples:c.examples,contexts:mergeContexts({},c.ctx,(L.ctxKept||{})[k]),updated_at:now});
  });
  if(rows.size)await upsertRules([...rows.values()]);
  // לפירוט "מה המערכת למדה": כל כלל שהשתנה, עם המצב שלו לפני ואחרי
  const changes=[...rows.entries()].map(([k,row])=>({wrong:row.wrong,right:row.right,before:byKey.get(k)||null,after:row}))
    .filter(c=>!c.before||(c.after.fixed||0)>(c.before.fixed||0));
  return {added,confirmed,changes};
}

export async function saveJob(job){
  try{chk(await sb().from('jobs').insert(job));}catch(e){console.warn('job not saved',e);}
}
// עבודות אחרונות שנלמדו: הנוסח שהמערכת הפיקה והנוסח הסופי (בלי הגולמי, שגדול)
export async function listJobsForMining(limit=20,from=0){
  return chk(await sb().from('jobs').select('id,name,baseline,final,created_at').not('baseline','is',null).not('final','is',null).order('created_at',{ascending:false}).range(from,from+limit-1));
}
// למדידת דיוק הדוברים: הגולמי (אחרי הזיהוי החכם) מול הסופי. רק עבודות שנשמר להן raw (הלמידה הראשונה מכל עבודה)
// עבודות (גם שלא הסתיימו) עם תמונת מצב של הזיהוי החכם, למדידת דיוק
export async function listWorksForAccuracy(limit=30){
  const r=chk(await sb().from('works').select('id,name,status,meta,html,updated_at').order('updated_at',{ascending:false}).limit(150));
  return r.filter(w=>w.meta&&w.meta.spSnap&&w.html).slice(0,limit);
}
export async function listJobsForAccuracy(limit=40){
  return chk(await sb().from('jobs').select('id,name,raw,baseline,final,created_at').not('raw','is',null).not('final','is',null).order('created_at',{ascending:false}).limit(limit));
}
// עבודות שעוד לא למדו מהן (אין להן שורה ב-jobs), עם הנוסח הנוכחי ב-html
export async function listWorksForMining(limit=20,from=0){
  return chk(await sb().from('works').select('id,name,baseline,html,learned_from').not('baseline','is',null).neq('baseline','').or('learned_from.is.null,learned_from.eq.').order('updated_at',{ascending:false}).range(from,from+limit-1));
}
// קריאה בלבד לסקירת הארכיון, כולל עבודות שכבר נלמדו בעבר.
export async function listHistoryWorks(limit=10,from=0){
  return chk(await sb().from('works').select('id,name,status,baseline,html,updated_at').eq('status','done').order('updated_at',{ascending:false}).order('id',{ascending:true}).range(from,from+limit-1));
}
export async function listHistoryJobs(limit=10,from=0){
  return chk(await sb().from('jobs').select('id,name,kind,baseline,final,incremental:summary->incremental,created_at').order('created_at',{ascending:false}).order('id',{ascending:true}).range(from,from+limit-1));
}
export async function countJobs(){
  const {count}=await sb().from('jobs').select('id',{count:'exact',head:true});
  return count||0;
}

/* ---------- עבודות ---------- */
const WORK_LIST='id,name,status,meta,created_at,updated_at';
export async function listWorks(){
  return chk(await sb().from('works').select(WORK_LIST).order('updated_at',{ascending:false}).limit(200));
}
// רק מתי העבודה עודכנה, כדי לדעת אם מחשב אחר שינה אותה
export async function workStamp(id){
  const r=chk(await sb().from('works').select('updated_at').eq('id',id).limit(1));
  return r[0]?r[0].updated_at:null;
}
export async function getWork(id){
  return chk(await sb().from('works').select('*').eq('id',id).single());
}
export async function createWork(w){
  const user_id=await uid();
  return chk(await sb().from('works').insert({user_id,...w}).select('*').single());
}
export async function updateWork(id,patch){
  const updated_at=new Date().toISOString();
  chk(await sb().from('works').update({...patch,updated_at}).eq('id',id));
  return updated_at;
}
export async function deleteWork(id){chk(await sb().from('works').delete().eq('id',id));}
