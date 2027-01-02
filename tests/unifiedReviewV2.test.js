import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildReviewQueue,reviewFilter,sameReviewRow} from '../lib/reviewV2/queue.js';
import {reviewWindow} from '../lib/reviewV2/playback.js';
import {evidenceForQueue} from '../lib/reviewV2/voiceReasons.js';

const row=(i,text,extra={})=>({row:i,t:i*10,end:i*10+10,text,speaker:'דני',verified:false,marks:[],...extra});
test('שורה אחת לכל פסקה: ספק, חפיפה, מילה, ראיות סותרות ושינוי נוסח',()=>{
  const rows=[row(0,'אני חושב, (מדברים ביחד)',{chk:'ספק',unsure:true,marks:[{label:'מילה חשודה',detail:'חושב'}]}),row(1,'כן')];
  const result=buildReviewQueue(rows,[{row:0,kind:'replacement',before:'חושבת',after:'חושב',risks:[]}],[{row:0,conflict:true,details:['קול: רונית']}]);
  assert.equal(result.length,1);assert.deepEqual(new Set(result[0].kinds),new Set(['speaker','overlap','text','voice','fidelity']));
  assert.match(result[0].reasons.find(r=>r.kind==='voice').label,/סותרות/);
  assert.equal(rows[0].chk,'ספק');assert.equal(rows[0].unsure,true);
});
test('אימות דובר אינו מעלים סתירה פעילה; דובר זמני מקובץ בלי שם מומצא',()=>{
  const result=buildReviewQueue([row(0,'אמרתי',{verified:true}),row(1,'כן',{speaker:'דובר לא מזוהה 2'})],[],[{row:0,conflict:true,details:['תוכן: רונית']}]);
  assert.equal(result[0].verified,true);assert.ok(result[0].kinds.includes('voice'));assert.ok(result[1].kinds.includes('speaker'));
});
test('סינון ושינוי מצב הבדיקה אינם מסירים סימונים',()=>{
  const list=buildReviewQueue([row(0,'א',{chk:'ספק'}),row(1,'ב',{unsure:true})]);
  assert.equal(reviewFilter(list,'speaker',{},false).length,2);
  assert.equal(reviewFilter(list,'all',{'p-0':'reviewed'},true).length,1);
  assert.equal(list[0].chk,'ספק');
});
test('פסקאות ללא זמן וממצאים ללא עוגן נמצאים ברשימה אחרי פסקאות עם זמן',()=>{
  const list=buildReviewQueue([row(0,'א',{t:null,chk:true}),row(1,'ב',{chk:true})],[{row:null,t:5,kind:'missing',before:'א',after:''}]);
  assert.deepEqual(list.map(x=>x.t),[5,10,null]);
});
test('שינוי טקסט, מין דקדוקי מסומן, זמן או אימות מבטל שימוש במצב הישן',()=>{
  const r=row(0,'אני חושב',{marksKey:'x',estimated:false});
  assert.ok(sameReviewRow(r,{...r}));
  for(const x of [{text:'אני חושבת'},{marksKey:'y'},{t:5},{verified:true},{chk:'חדש'}])assert.equal(sameReviewRow(r,{...r,...x}),false);
});
test('נגן תחום לטווחים שנבחרו, לא מנגן פערים או זמן לא ידוע, עד 45 שניות כולל הקשר',()=>{
  const ranges=[{start:10,end:20},{start:40,end:100}];
  assert.deepEqual(reviewWindow({t:12,end:25},5,ranges,100),{start:10,stop:20,truncated:true});
  assert.equal(reviewWindow({t:25,end:40},5,ranges,100),null);
  assert.equal(reviewWindow({t:null,end:90},5,ranges,100),null);
  assert.equal(reviewWindow({t:100,end:110},5,ranges,100),null);
  const w=reviewWindow({t:50,end:500},5,ranges,150);assert.equal(w.stop-w.start,45);
});
test('שילוב ראיית מין והתוכן מציג סתירה, ולא מחליף מילה',()=>{
  const r=evidenceForQueue(0,{gender:{assigned:'m',acoustic:'f',pitch:{median:230},mismatches:[{word:'חושבת'}],candidates:[],voiceConflict:true},conflict:true});
  assert.ok(r.details.some(s=>s.includes('ראיות מין/שיוך סותרות')));
  assert.ok(r.details.some(s=>s.includes('רמז ניסיוני')));
});
test('כל שלושת נתיבי ההשמעה/דגימה/מעבר אינם מאמתים או מנקים סימוני דובר',()=>{
  const work=readFileSync(new URL('../components/WorkScreen.js',import.meta.url),'utf8');
  const playback=work.slice(work.indexOf('  function onTime(){'),work.indexOf('  // הזמן של נקודה בתוך פסקה'));
  assert.doesNotMatch(playback,/removeAttribute\(['"]data-spchk|setVerified\(/);
  const samples=readFileSync(new URL('../components/work/speakers/useSamples.js',import.meta.url),'utf8');
  assert.doesNotMatch(samples,/setVerified\(/);
  const hook=readFileSync(new URL('../components/work/FinalCheck.js',import.meta.url),'utf8');
  assert.doesNotMatch(hook,/removeAttribute\(|setVerified\(/);
  assert.match(hook,/window\.confirm/);assert.match(hook,/onVerify\(p\)/);
});
