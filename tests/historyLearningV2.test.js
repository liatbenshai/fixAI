import test from 'node:test';
import assert from 'node:assert/strict';
import {selectHistoryPairs} from '../lib/learningV2/historySources.js';
import {scanHistory} from '../lib/learningV2/historyScan.js';

const work=(id,name,baseline,final,extra={})=>({id,name,baseline,final,status:'done',updated_at:'2026-12-30',...extra});
const job=(id,name,baseline,final,extra={})=>({id,name,baseline,final,kind:'edit',created_at:'2026-12-31',...extra});
test('עבודה גמורה גוברת על גרסאות למידה של אותו תמליל',()=>{
  const v=selectHistoryPairs([work(1,'עבודה א','בסיס','סופי')],[
    job(2,' עבודה  א ','ישן','תיקון'),job(3,'עבודה א','שלב','תיקון', {incremental:true}),
    job(4,'עבודה ב','בסיס ב','סופי ב')]);
  assert.equal(v.pairs.length,2);
  assert.equal(v.pairs[0].final,'סופי');
  assert.equal(v.stats.duplicates,1);
  assert.equal(v.stats.incremental,1);
});
test('נוסח זהה תחת שמות שונים, חסרי שם ומסמכים חסרים לא מגדילים את המדגם',()=>{
  const v=selectHistoryPairs([work(1,'א','אותו בסיס','סופי'),work(2,'ב','אותו  בסיס','סופי'),
    work(3,'ג','','סופי'),work(4,'ד','לא סופי','פתוח',{status:'open'})],
    [job(5,'','בסיס אחר','סופי אחר')]);
  assert.equal(v.pairs.length,1);
  assert.equal(v.stats.duplicates,1);
  assert.equal(v.stats.missing,1);
  assert.equal(v.stats.unnamed,1);
});
test('בחירת צילום המצב העדכני כשאין עבודה גמורה',()=>{
  const v=selectHistoryPairs([],[
    job(1,'א','בסיס ישן','ישן',{created_at:'2026-12-25'}),
    job(2,'א','בסיס חדש','חדש')]);
  assert.equal(v.pairs[0].final,'חדש');
});
test('עם ואם: תיקונים ומופעים שנשארו בעבודה ללא תיקונים נספרים בנפרד',async()=>{
  const works=[
    work(1,'א','הלכתי אם חברים אתמול','הלכתי עם חברים אתמול'),
    work(2,'ב','הלכתי אם חברים בערב','הלכתי עם חברים בערב'),
    work(3,'ג','אם ירד גשם נשאר בבית','אם ירד גשם נשאר בבית'),
    work(4,'ד','הלכתי אם חברים בבוקר','הלכתי אם חברים בבוקר')
  ];
  const r=await scanHistory({works,jobs:[],rules:[{wrong:'אם',right:'עם',mode:'learn'}]});
  const x=r.rows.find(x=>x.wrong==='אם'&&x.right==='עם');
  assert.ok(x);assert.equal(x.works,2);assert.equal(x.fixed,2);assert.equal(x.kept,2);assert.equal(x.keptWorks,2);
  assert.equal(x.saved,'learn');
  assert.ok(x.contexts.some(c=>c.works===2&&c.kept===1));
});
test('תיקון הפוך מופיע כראיה סותרת אפילו בעבודה אחת',async()=>{
  const works=[work(1,'א','הלכתי אם דני','הלכתי עם דני'),work(2,'ב','באתי אם דני','באתי עם דני'),work(3,'ג','עם יבוא דני','אם יבוא דני')];
  const x=(await scanHistory({works,jobs:[]})).rows.find(r=>r.wrong==='אם'&&r.right==='עם');
  assert.equal(x.reverse,1);
});
test('אין למידה ממילה קטועה או מתיקון חד-פעמי',async()=>{
  const works=[work(1,'א','הנוש-, הזה עלה','הנושא, הזה עלה'),work(2,'ב','הנוש-, ההוא עלה','הנושא, ההוא עלה'),work(3,'ג','המועץ דיבר','המועצת דיברה')];
  const r=await scanHistory({works,jobs:[]});
  assert.equal(r.rows.length,0);
});
test('ביטול מחזיר ללא תוצאות חלקיות',async()=>{
  const r=await scanHistory({works:[work(1,'א','אחד','שניים')],jobs:[],cancelled:()=>true});
  assert.equal(r,null);
});
