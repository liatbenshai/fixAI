import {fmtTime,isoToHeb,processRaw,withCodes} from './doc.js';
import {baseName} from './folders.js';
import {loadDict} from './hebDict.js';
import {metaWithRanges} from './range.js';
import {shortOf} from './names.js';
import {tnameOf,roleOfC} from '../components/work/SmartRedo.js';

// בניית מה שנשמר בעבודה חדשה: תמלול מההתחלה (בלי פלט AI), ועיבוד של פלט שהודבק.
// הועבר מ-NewWork.js בלי שינוי התנהגות. p: כל מה שהמסך יודע (שדות הטופס, הדוברים, התיקייה וההקלטה).

// תמלול מההתחלה: עבודה ריקה עם הקלטה
export function scratchWork(p,year){
  const {names,useRole,meeting,recDate,recTime,fo,order,folder,audio,wVars,rng,ctxMeta,name,meetingType,jobNo,due}=p;
  const speakers=withCodes(names.map(c=>{
    if(useRole&&tnameOf(c,true,meeting)!==c.name.trim())return {name:tnameOf(c,true,meeting),gender:c.gender||'',full:(c.full||'').trim()||c.name.trim()+', '+roleOfC(c)};
    const full=meeting&&(c.full||'').trim()?c.full.trim():'';
    return {name:full?(shortOf(full)||c.name.trim()):c.name.trim(),gender:c.gender||'',...(full?{full}:{})};
  }));
  const meta={recDate,recTime:recTime||undefined,fDate:isoToHeb(recDate),fYear:year,fOrder:fo?'':order.trim(),folder:folder||undefined,
    fName:baseName(audio.file.name),fLen:audio.duration?fmtTime(audio.duration,true):'',
    audioName:audio.file.name,audioSize:audio.file.size,duration:audio.duration,
    client:names,scratch:true,vars:Object.keys(wVars).length?wVars:undefined,ctx:ctxMeta,meetingType:meetingType||undefined,jobNo:jobNo||undefined,due:due||undefined};
  {const mr=metaWithRanges(meta,rng);if(mr&&mr.ranges)meta.ranges=mr.ranges;}
  return {name:name.trim()||baseName(audio.file.name)||'עבודה ללא שם',raw:'',baseline:'',html:'<p data-t="0"><br></p>',speakers,meta};
}

// עיבוד פלט שהודבק: מחזיר את מה ש-createWork מקבל
export async function processedWork(p,year){
  const {names,rows,raw,settings,rules,useRole,meeting,recDate,recTime,fo,order,folder,audio,wVars,rng,ctxMeta,smartSum,name,meetingType,jobNo,due}=p;
  // ישיבה: בתמליל השם המקוצר (עו"ד י. כהן), וברשימת המשתתפים השם המלא
  const fullBy=Object.fromEntries(names.filter(c=>meeting&&(c.full||'').trim()).map(c=>[c.name.trim(),c.full.trim()]));
  // תפקיד במקום שם בתמליל (כמו בטכניון): "התובע", "השופט א'"
  const labelBy=useRole?Object.fromEntries(names.map(c=>[c.name.trim(),tnameOf(c,true,meeting)]).filter(([n,l])=>l&&l!==n)):{};
  const rowsT=rows.map(r=>labelBy[r.name]?{...r,name:labelBy[r.name]}:fullBy[r.name]?{...r,name:shortOf(fullBy[r.name])||r.name}:r);
  await loadDict();   // מילון עברי: מילה תקינה לא תסומן כחשודה
  const res=processRaw({raw,rows:rowsT,settings,rules,year,meeting});
  const fullByShort=Object.fromEntries(Object.values(fullBy).map(f=>[shortOf(f),f]));
  res.speakers=res.speakers.map(sp=>fullByShort[sp.name]?{...sp,full:fullByShort[sp.name]}:sp);
  const realBy=Object.fromEntries(names.filter(c=>labelBy[c.name.trim()]).map(c=>[labelBy[c.name.trim()],(c.full||'').trim()||c.name.trim()+', '+roleOfC(c)]));
  res.speakers=res.speakers.map(sp=>realBy[sp.name]?{...sp,full:realBy[sp.name]}:sp);
  const meta={recDate,recTime:recTime||undefined,fDate:isoToHeb(recDate),fYear:year,fOrder:fo?'':order.trim(),folder:folder||undefined,
    fName:audio?baseName(audio.file.name):'',
    fLen:audio&&audio.duration?fmtTime(audio.duration,true):'',
    audioName:audio?audio.file.name:'',audioSize:audio?audio.file.size:0,duration:audio?audio.duration:null,
    client:names,mapping:rows.map(({orig,name,gender,count})=>({orig,name,gender,count})),
    report:res.report,foreign:res.foreign,vars:Object.keys(wVars).length?wVars:undefined,ctx:ctxMeta,smart:smartSum||undefined,meetingType:meetingType||undefined,jobNo:jobNo||undefined,due:due||undefined};
  {const mr=metaWithRanges(meta,rng);if(mr&&mr.ranges)meta.ranges=mr.ranges;}
  return {name:name.trim()||'עבודה ללא שם',raw,baseline:res.baseline,html:res.html,speakers:res.speakers,meta};
}
