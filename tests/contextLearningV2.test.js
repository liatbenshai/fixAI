import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLearnFn,learnFromPair,ruleKey} from '../lib/learn.js';
import {stripAll} from '../lib/engine.js';
import {scanHistory} from '../lib/learningV2/historyScan.js';

const k=ruleKey('אם','עם');
const rule=(x={})=>({id:'r',wrong:'אם',right:'עם',fixed:9,kept:0,mode:'learn',contexts:{'c:הלכתי|חברים':{fixed:4,kept:0}},...x});
const th={autoConf:.75,autoMin:2,flagConf:.25,jobs:{[k]:[3,'א']},distinctJobs:{[k]:['id1','id2']}};
const apply=(rs,text,opts={})=>{
 const ls={auto:0,flag:0},fn=makeLearnFn(rs,th,{contextV2:true,isWord:w=>['אם','עם','מילים'].includes(w),...opts});
 return {text:stripAll(fn?fn(text,ls):text),...ls};
};
test('עם ואם: מילה תקינה מוצעת בהקשר תואם אבל אינה מוחלפת אוטומטית',()=>{
 assert.deepEqual(apply([rule()],'הלכתי אם חברים. אם ירד גשם.'),{text:'הלכתי אם חברים. אם ירד גשם.',auto:0,flag:1});
});
test('אישור מפורש לחוק הקשר מכובד, אך לא מחוץ להקשר',()=>{
 const r=rule({contexts:{'c:הלכתי|חברים':{mode:'always'}}});
 assert.deepEqual(apply([r],'הלכתי אם חברים. אם ירד גשם.'),{text:'הלכתי עם חברים. אם ירד גשם.',auto:1,flag:0});
});
test('כלל כבוי נותר כבוי גם כשההקשר תואם; כלל רק לסמן לא מוחלף',()=>{
 assert.equal(apply([rule({mode:'off'})],'הלכתי אם חברים').flag,0);
 assert.equal(apply([rule({mode:'flag'})],'הלכתי אם חברים').auto,0);
});
test('מילה שלא במילון אינה מתוקנת אוטומטית אחרי תיקון אחד או בלי היסטוריית עבודות',()=>{
 const r={id:'m',wrong:'מועץ',right:'מועצת',mode:'learn',fixed:1,kept:0};
 assert.deepEqual(apply([r],'מועץ העיר'),{text:'מועץ העיר',auto:0,flag:1});
 assert.deepEqual(apply([{...r,fixed:9}],'מועץ העיר'),{text:'מועץ העיר',auto:0,flag:1});
});
test('מילה לא מוכרת עם ראיות חזקות ועבודות נפרדות ניתנת לתיקון מסומן',()=>{
 const r=rule({wrong:'מועץ',right:'מועצת',contexts:{}});
 const ls={auto:0,flag:0},fn=makeLearnFn([r],{...th,jobs:{[ruleKey(r.wrong,r.right)]:[3,'ב']},distinctJobs:{[ruleKey(r.wrong,r.right)]:['id1','id2']}},{contextV2:true,isWord:w=>w==='מועצת'});
 assert.equal(stripAll(fn('מועץ העיר',ls)),'מועצת העיר');assert.equal(ls.auto,1);
});
test('שתי חלופות מתחרות אינן גורמות להחלפה אוטומטית',()=>{
 const r=rule({mode:'always'}),r2=rule({id:'r2',right:'אמ',mode:'always'});
 assert.deepEqual(apply([r,r2],'הלכתי אם חברים'),{text:'הלכתי אם חברים',auto:0,flag:1});
});
test('הקשר דו צדדי מאותר ובודק את שני הצדדים',()=>{
 const L=learnFromPair('הלכתי אם חברים היום','הלכתי עם חברים היום');
 assert.equal(L.candidates[0].ctx['c:הלכתי|חברים'],1);
});
const w=(n,base,final)=>({id:n,name:'עבודה '+n,status:'done',baseline:base,final});
const getCtx=async works=>{
 const r=await scanHistory({works,jobs:[]});
 return r.rows.find(r=>r.wrong==='אם'&&r.right==='עם').contexts.find(c=>c.key==='c:הלכתי|חברים');
};
test('שתי עבודות בלבד אינן מספקות בדיקה בלתי תלויה',async()=>{
 const c=await getCtx([w(1,'הלכתי אם חברים אתמול','הלכתי עם חברים אתמול'),w(2,'הלכתי אם חברים היום','הלכתי עם חברים היום')]);
 assert.equal(c.replay.status,'insufficient');assert.equal(c.replay.attempts,0);
});
test('שלוש עבודות תומכות מאפשרות בדיקה מול שתי עבודות אחרות בכל פעם',async()=>{
 const c=await getCtx([w(1,'הלכתי אם חברים אתמול','הלכתי עם חברים אתמול'),w(2,'הלכתי אם חברים היום','הלכתי עם חברים היום'),w(3,'הלכתי אם חברים בערב','הלכתי עם חברים בערב')]);
 assert.equal(c.replay.status,'supported');assert.equal(c.replay.agree,3);
});
test('עבודה בה המילה נשארה חושפת תחזית שגויה בבדיקת השארת עבודה בחוץ',async()=>{
 const c=await getCtx([w(1,'הלכתי אם חברים אתמול','הלכתי עם חברים אתמול'),w(2,'הלכתי אם חברים היום','הלכתי עם חברים היום'),w(3,'הלכתי אם חברים בערב','הלכתי אם חברים בערב')]);
 assert.equal(c.replay.status,'conflict');assert.equal(c.replay.disagree,1);
});
test('תיקון אחר באותו הקשר נחשב ראיה נגדית ולא נעלם',async()=>{
 const c=await getCtx([w(1,'הלכתי אם חברים אתמול','הלכתי עם חברים אתמול'),w(2,'הלכתי אם חברים היום','הלכתי עם חברים היום'),w(3,'הלכתי אם חברים בערב','הלכתי אמ חברים בערב')]);
 assert.equal(c.other,1);assert.equal(c.replay.status,'conflict');
});

import {bumpDistinctWorks} from '../lib/learningV2/distinctWorks.js';
test('A→B→A: מזהי עבודות יציבים אינם נספרים שוב',()=>{
 let m={};
 for(const id of ['a','b','a'])m=bumpDistinctWorks(m,[k],id,new Set([k]));
 assert.deepEqual(m[k],['a','b']);
 assert.deepEqual(bumpDistinctWorks({},[k],null,new Set([k])),{});
});
test('מונה ישן ללא מזהי עבודה אינו מספק אישור אוטומטי',()=>{
 const r=rule({wrong:'מועץ',right:'מועצת',contexts:{}});
 const ls={auto:0,flag:0},fn=makeLearnFn([r],{...th,jobs:{[ruleKey(r.wrong,r.right)]:[999,'ב']}},{contextV2:true,isWord:w=>w==='מועצת'});
 assert.equal(stripAll(fn('מועץ העיר',ls)),'מועץ העיר');assert.equal(ls.flag,1);
});

import {previewHistoryContexts} from '../lib/learningV2/historyContextPreview.js';
test('הדגמה מתוך ההיסטוריה: רק הקשר מתאים, ללא שינוי בטקסט או מעבר שורה',async()=>{
 const result=await scanHistory({works:[w(1,'הלכתי אם חברים אתמול','הלכתי עם חברים אתמול'),w(2,'הלכתי אם חברים היום','הלכתי עם חברים היום'),w(3,'הלכתי אם חברים בערב','הלכתי עם חברים בערב')],jobs:[]});
 const text='הלכתי אם חברים מחר.\nאם ירד גשם.\nהלכתי\nאם חברים.\nהלכתי א-, חברים.';
 const out=previewHistoryContexts(text,result.rows);
 assert.equal(out.length,1);assert.equal(out[0].right,'עם');assert.equal(out[0].line,1);
 assert.ok(out[0].contexts.some(c=>c.replay.status==='supported'));
});
