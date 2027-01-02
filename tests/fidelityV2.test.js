import test from 'node:test';
import assert from 'node:assert/strict';
import {runPipeline,stripAll} from '../lib/engine.js';
import {compareSpeech,compareFlat} from '../lib/fidelityV2/compare.js';
import {speechWords} from '../lib/fidelityV2/wordEvidence.js';
import {assessSpellProposal,inAnnotation} from '../lib/fidelityV2/spellPolicy.js';
import {makeLearnFn,ruleKey} from '../lib/learn.js';
import {scanHistory} from '../lib/learningV2/historyScan.js';

test('תמלול מילולי גם כאשר ההגדרות הישנות ביקשו ניקוי היסוסים וגמגום',()=>{
 const r=runPipeline('דובר 1: אני אה אמ מ-מ-ממש כן כן חושב.',{verbatim:true,dropAh:true,opts:{optStutterKeep:false,optNum:false}});
 const s=stripAll(r.lines[0].content);
 assert.match(s,/אה/);assert.match(s,/אמ/);assert.match(s,/מ-, מ-, ממש/);assert.match(s,/כן, כן/);
});
test('קטיעה מפורשת לפני מספר אינה נבלעת',()=>{
 const r=runPipeline('דובר 1: אמרתי מ-, מאה אנשים ול-, 60 שקלים.',{verbatim:true,opts:{optNum:false}});
 const s=stripAll(r.lines[0].content);assert.match(s,/מ-, מאה/);assert.match(s,/ל-, 60/);
});
test('הבדלי פיסוק וניקוד אינם נספרים כמילים, חפיפה וחותמות אינן דיבור',()=>{
 const r=compareFlat('הוּא אמר, כן (מדברים יחד) [00:12]','הוא אמר כן.');
 assert.equal(r.totals.groups,0);
});
test('הסרת חזרה או מילת מילוי אינה נעלמת בהשוואה',()=>{
 const r=compareSpeech([{text:'אני אה כן כן חושב'}],[{text:'אני כן חושב',row:4,t:20}]);
 assert.equal(r.totals.missing,2);assert.ok(r.totals.sensitive>0);assert.equal(r.changes[0].row,4);assert.ok(r.changes[0].approx);
});
test('תוספת מילה והחלפת שלילה נספרות כסוגי שינוי נפרדים',()=>{
 const r=compareSpeech([{text:'הוא אמר לא שילמתי אתמול בבית'}],[{text:'הוא אמר כן שילמתי אתמול בבית היום'}]);
 assert.equal(r.totals.replaced,1);assert.equal(r.totals.added,1);
 assert.ok(r.changes.some(c=>c.before==='לא'&&c.risks.length));
});
test('מיקום ההחלפה נקשר לפסקה הנוכחית, לא לשם הדובר',()=>{
 const r=compareSpeech([{text:'חברי מועץ העיר'}],[{text:'חברי',row:1},{text:'מועצת העיר',row:3,t:15}]);
 assert.equal(r.changes[0].row,3);assert.equal(r.changes[0].t,15);assert.equal(r.changes[0].after,'מועצת');
});
test('הגבלת התצוגה אינה מעלימה שינויים מהספירה',()=>{
 const r=compareSpeech([{text:'אחד שני שלישי'}],[{text:'ראשון שני אחרון'}],1);
 assert.equal(r.totals.groups,2);assert.equal(r.changes.length,1);assert.equal(r.omitted,1);
});
test('הצעות AI: לא מחיקה או תוספת, מותר פיצול באותן אותיות, סימון שלילה',()=>{
 assert.equal(assessSpellProposal('אני אה חושבת','אני חושבת'),null);
 assert.equal(assessSpellProposal('חושב','אני חושב'),null);
 assert.ok(assessSpellProposal('ראשהעיר','ראש העיר').reviewOnly);
 assert.ok(assessSpellProposal('לא','לו').risks.length);
 assert.equal(assessSpellProposal('הנוש-,','הנושא'),null);
 assert.ok(inAnnotation('אמר (צוחק) משהו',5,4));
});
test('כלל נלמד המחליף מילת היסוס מסומן בלבד גם כשהצטברו ראיות',()=>{
 const r={id:'r',wrong:'אהה',right:'היה',fixed:9,kept:0,mode:'learn',contexts:{}};
 const k=ruleKey(r.wrong,r.right);
 const fn=makeLearnFn([r],{autoConf:.75,autoMin:2,flagConf:.25,jobs:{[k]:[2,'ב']},distinctJobs:{[k]:['a','b']}},{contextV2:true,isWord:w=>w==='היה'});
 const ls={auto:0,flag:0};assert.equal(stripAll(fn('אהה טוב',ls)),'אהה טוב');assert.equal(ls.flag,1);
});
test('סריקת ארכיון סופרת גם השמטות ותוספות שאינן נלמדות ככלל כתיב',async()=>{
 const r=await scanHistory({works:[{id:1,name:'א',status:'done',baseline:'אני אה חושב',final:'אני חושב'},{id:2,name:'ב',status:'done',baseline:'אני חושבת',final:'אני גם חושבת'}],jobs:[]});
 assert.equal(r.fidelity.missing,1);assert.equal(r.fidelity.added,1);assert.equal(r.fidelity.groups,2);
});
