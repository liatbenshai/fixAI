import test from 'node:test';
import assert from 'node:assert/strict';
import {scanHistory} from '../lib/learningV2/historyScan.js';
import {buildHistoryReviewModel} from '../lib/learningV2/historyReviewModel.js';
import {historyReviewFind} from '../lib/learningV2/historyReviewFind.js';
import {buildReviewQueue,reviewFilter} from '../lib/reviewV2/queue.js';

const work=(id,baseline,final)=>({id,name:'עבודה '+id,baseline,final,status:'done'});
const works=[
  work(1,'הלכתי אם חברים אתמול','הלכתי עם חברים אתמול'),
  work(2,'הלכתי אם חברים בערב','הלכתי עם חברים בערב'),
  work(3,'הלכתי אם חברים בבוקר','הלכתי עם חברים בבוקר'),
  work(4,'אם יבוא דני אז נלך','אם יבוא דני אז נלך'),
  work(5,'עם יבוא דני נלך','אם יבוא דני נלך')
];
const scan=async (items=works,rules=[])=>buildHistoryReviewModel(await scanHistory({works:items,jobs:[],rules}));
const row=(text,extra={})=>({row:0,text,speaker:'דני',t:5,...extra});
test('מחיל הצעה בתמליל חדש רק כשיש הקשר דו צדדי משלוש עבודות',async()=>{
  const m=await scan();
  assert.equal(m.count,1);
  const match=historyReviewFind([row('הלכתי אם חברים היום')],m,{workId:6});
  assert.equal(match.findings.length,1);
  assert.equal(match.findings[0].right,'עם');
  assert.equal(match.findings[0].works,3);
  assert.equal(match.findings[0].reverse,1);
  assert.equal(historyReviewFind([row('אם יבוא דני')],m).findings.length,0);
  assert.equal(historyReviewFind([row('הלכתי אם שכנים')],m).findings.length,0);
  assert.equal((await scan(works.slice(0,2))).count,0);
});
test('דוגמה נגדית באותו הקשר מונעת הפעלתו',async()=>{
  const m=await scan([...works,work(7,'הלכתי אם חברים מחר','הלכתי אם חברים מחר')]);
  assert.equal(m.count,0);
});
test('לא מציע על עבודה ששימשה מקור, לפי מזהה או שם מנורמל',async()=>{
  const m=await scan();
  assert.equal(historyReviewFind([row('הלכתי אם חברים היום')],m,{workId:1}).status,'source');
  assert.equal(historyReviewFind([row('הלכתי אם חברים היום')],m,{workId:11,workName:' עבודה  2 '}).findings.length,0);
});
test('לא חוצה פסקאות, משפטים, הערות, מילים קטועות או שורת הערה',async()=>{
  const m=await scan();
  for(const text of ['הלכתי. אם חברים','הלכתי אם. חברים','הלכתי\nאם חברים','הלכתי (מדברים יחד) אם חברים',
    'הלכתי אם [לא ברור] חברים','הלכתי אם-, חברים','הלכתי אם חברים-','[הלכתי אם חברים]']){
    assert.equal(historyReviewFind([row(text)],m).findings.length,0,text);
  }
  assert.equal(historyReviewFind([row('הלכתי'),row('אם חברים',{row:1})],m).findings.length,0);
  assert.equal(historyReviewFind([row('הלכתי אם חברים',{skip:true})],m).findings.length,0);
});
test('הוראות המשתמשת גוברות גם אם נוספו לאחר הסריקה',async()=>{
  const m=await scan(),rows=[row('הלכתי אם חברים')];
  const rule={wrong:'אם',right:'עם'};
  const options=[
    {rules:[{...rule,mode:'off'}]},
    {rules:[{...rule,contexts:{'b:הלכתי':{mode:'off'}}}]},
    {settings:{okWords:['אם']}},
    {settings:{okCtx:[{w:'אם',k:'a:חברים'}]}}
  ];
  for(const opts of options)assert.equal(historyReviewFind(rows,m,opts).findings.length,0);
  assert.equal((await scan(works,[{...rule,mode:'off'}])).count,0);
});
test('רכז הבדיקה מרכז את הראיות בפסקה בלי לשנות מילה או לאמת דובר',async()=>{
  const m=await scan(),rows=[row('הלכתי אם חברים הלכתי אם חברים',{chk:true})];
  const found=historyReviewFind(rows,m).findings;
  assert.equal(found.length,1);
  const items=buildReviewQueue(rows,[],[],found);
  assert.equal(items.length,1);
  assert.equal(items[0].text,rows[0].text);
  assert.ok(!items[0].verified);
  assert.equal(reviewFilter(items,'learning').length,1);
  assert.ok(items[0].reasons.some(r=>r.kind==='learning'&&r.detail.includes('3 עבודות')));
});
test('בלי הפעלה אין הצעות',()=>{
  assert.deepEqual(historyReviewFind([row('הלכתי אם חברים')],null),{status:'inactive',findings:[]});
});
