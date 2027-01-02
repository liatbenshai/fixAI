import test from 'node:test';
import assert from 'node:assert/strict';
import {runPipeline,stripAll} from '../lib/engine.js';
import {contentOfLines,contentOfText} from '../lib/learn.js';
import {DEFAULT_TAGS} from '../lib/typing.js';
import {buildDocx} from '../lib/docx.js';
import {planRules} from '../lib/applyRules.js';
import {planPunct} from '../lib/punct.js';
import {PLAIN_OVERLAP_NOTE,LEGACY_UNCLEAR_NOTE,splitOverlapLines,withoutOverlapNotes} from '../lib/speakerV2/overlapFormat.js';

const run=(raw,cfg={})=>runPipeline(raw,{opts:{},year:'2026',...cfg});
const clean=lines=>lines.map(l=>({...l,content:stripAll(l.content)}));
const utterances=`רונית: (0:10) אני חושבת שאנחנו צריכים לבחון את הנושא,
דני: (0:12) [crosstalk] כבר בדקנו.
רונית: (0:14) לפני שאנחנו מקבלים החלטה סופית.`;
const expected=[
  {speaker:'רונית',content:'אני חושבת שאנחנו צריכים לבחון את הנושא,',t:10},
  {speaker:null,content:PLAIN_OVERLAP_NOTE,note:true,t:12},
  {speaker:'דני',content:'כבר בדקנו.',t:12},
  {speaker:'רונית',content:'לפני שאנחנו מקבלים החלטה סופית.',t:14}
];
test('הדוגמה שאושרה: פסיק ברונית, הערה לפני דני, חזרה לרונית',()=>{
  assert.deepEqual(clean(run(utterances).lines),expected);
});
test('הגדרה ישנה עם קושי בפענוח אינה הופכת חפיפה לקביעה של אי-פענוח',()=>{
  assert.deepEqual(clean(run(utterances,{params:{crossText:LEGACY_UNCLEAR_NOTE}}).lines),expected);
});
test('הערה עצמאית בין הדוברים נשארת במקומה ושומרת את הזמן',()=>{
  const raw=utterances.replace('דני: (0:12) [crosstalk]','(0:12) (מדברים יחד)\nדני: (0:12)');
  assert.deepEqual(clean(run(raw).lines),expected);
});
test('סימון קושי בפענוח נשאר מקומי לדובר שהטקסט שלו מסומן',()=>{
  const got=clean(run(utterances.replace('כבר בדקנו.','כבר [inaudible] בדקנו.')).lines);
  assert.equal(got[0].content,expected[0].content);
  assert.equal(got[1].content,PLAIN_OVERLAP_NOTE);
  assert.equal(got[2].content,'כבר [לא ברור] בדקנו.');
  assert.equal(got[3].content,expected[3].content);
});
test('סימון מפורש של חפיפה לא ניתנת לפענוח נשמר בנפרד',()=>{
  const raw=utterances.replace('[crosstalk]',LEGACY_UNCLEAR_NOTE);
  assert.equal(clean(run(raw).lines)[1].content,LEGACY_UNCLEAR_NOTE);
  assert.equal(clean(run(raw,{params:{crossText:PLAIN_OVERLAP_NOTE}}).lines)[1].content,LEGACY_UNCLEAR_NOTE);
});
test('אין משנים נקודה של משפט שהסתיים או מניחים שכל חפיפה קטעה אותו',()=>{
  for(const trail of ['.','?']){
    const result=run(utterances.replace('הנושא,','הנושא'+trail));
    assert.equal(result.lines[0].content.endsWith(trail),true);
  }
  const result=run(utterances.replace('הנושא,','הנושא'));
  assert.equal(result.lines[0].content,'אני חושבת שאנחנו צריכים לבחון את הנושא.');
});
test('פסיק מפורש לפני ההערה נשמר גם אם פונקציית למידה/פיסוק מנסה להחליפו',()=>{
  const replace=s=>s.replace(/,$/,'.');
  const result=run(utterances,{learnFn:replace,punctFn:replace});
  assert.deepEqual(clean(result.lines),expected);
  assert.equal(result.report['פסיקים שנשמרו לפני חפיפה'],1);
});
test('הערה אינה נבלעת באיחוד פסקאות אפילו אם אותו דובר מופיע משני צדדיה',()=>{
  const raw='רונית: (0:10) אני, אני רוצה,\n(מדברים יחד)\nרונית: (0:12) אה, להוסיף משהו.';
  const result=clean(run(raw).lines);
  assert.deepEqual(result.map(l=>l.speaker),['רונית',null,'רונית']);
  assert.equal(result[0].content,'אני, אני רוצה,');
  assert.equal(result[2].content,'אה, להוסיף משהו.');
  assert.equal(result[2].t,12);
});
test('הערות המופיעות בתוך פסקה מסומנות לפי הסדר בלי להמציא חותמות זמן',()=>{
  const line={speaker:'דני',t:12,content:'כן, כן, [crosstalk] רגע, (מדברים יחד) לא.'};
  const r=splitOverlapLines([line],LEGACY_UNCLEAR_NOTE);
  assert.equal(r.count,2);
  assert.deepEqual(r.lines.map(l=>l.content),['כן, כן,',PLAIN_OVERLAP_NOTE,'רגע,',PLAIN_OVERLAP_NOTE,'לא.']);
  assert.deepEqual(r.lines.map(l=>l.t),[12,undefined,undefined,undefined,undefined]);
});
test('אם אין תווית דובר, לא ממציאים דובר חדש או משייכים לאחר',()=>{
  const raw='רונית: אני רוצה,\n[crosstalk]\nמשהו נוסף.';
  assert.deepEqual(clean(run(raw).lines).map(l=>l.speaker),['רונית',null,null]);
});
test('הערת חפיפה אינה מילים ללמידה, אבל "מדברים יחד" שנאמר בדיבור נשמר',()=>{
  const lines=run(utterances).baseline;
  const expectedText=lines.filter(l=>l.speaker).map(l=>l.content).join(' ');
  assert.equal(contentOfLines(lines),expectedText);
  const paras=lines.map(l=>({speaker:l.speaker,text:l.content}));
  paras.push({speaker:'רונית',text:'אנחנו מדברים יחד.'},{speaker:null,text:LEGACY_UNCLEAR_NOTE});
  assert.equal(withoutOverlapNotes(paras),expectedText+' אנחנו מדברים יחד.');
  assert.equal(contentOfText('רונית: אנחנו מדברים יחד.\n(מדברים יחד)\nדני: כן.'),'אנחנו מדברים יחד. כן.');
});
test('כאשר כללי תגיות כבויים אין יצירה אוטומטית של הערה',()=>{
  const out=run(utterances,{opts:{optTags:false}}).lines;
  assert.equal(out.length,3);assert.ok(out[1].content.includes('[crosstalk]'));
});
test('גם תכנון תיקוני פיסוק בעבודה קיימת אינו מציע שינוי הפסיק המפורש',()=>{
  const node={data:'אני את הנושא,',parentElement:null,nextSibling:null,previousSibling:null};
  const note={className:'note',textContent:PLAIN_OVERLAP_NOTE,querySelector:()=>null,children:[]};
  const p={className:'',textContent:'רונית: אני את הנושא,',querySelector:()=>({}),children:[node],nextElementSibling:note};
  const root={querySelectorAll:()=>[p,note]};
  const stats={'l:את|הנושא':{',>.':2}};
  const doc=globalThis.document,filter=globalThis.NodeFilter;
  try{
    globalThis.NodeFilter={SHOW_TEXT:4};
    globalThis.document={createTreeWalker(el){let i=0;return {nextNode:()=>el.children[i++]||null};}};
    assert.equal(planPunct(root,stats).changes.length,0);
    p.nextElementSibling=null;
    assert.equal(planPunct(root,stats).changes.length,1);
  }finally{
    if(doc===undefined)delete globalThis.document;else globalThis.document=doc;
    if(filter===undefined)delete globalThis.NodeFilter;else globalThis.NodeFilter=filter;
  }
});

test('תגית לא מפוענחת בסוגריים מרובעים הופכת להערה עצמאית בסוגריים עגולים',()=>{
  const raw=utterances.replace('[crosstalk]','[מדברים יחד- לא ניתן לפענח מה נאמר]');
  assert.equal(run(raw,{params:{crossText:PLAIN_OVERLAP_NOTE}}).lines[1].content,'(מדברים יחד- לא ניתן לפענח מה נאמר)');
});

test('תגית מדברים יחד זמינה להוספה ידנית לצד ההערה המורחבת',()=>{
  assert.equal(DEFAULT_TAGS.block.at(-1),'מדברים יחד');
  assert.equal(DEFAULT_TAGS.block[1],'מדברים יחד - לא ניתן לפענח חד משמעית מה שנאמר');
  assert.ok(DEFAULT_TAGS.block.includes('מדברים יחד - לא ניתן לפענח חד משמעית מה שנאמר'));
});
test('מסמך Word הפשוט משמר את הפסיק, את שורת ההערה ואת סדר הדוברים',()=>{
  const paras=clean(run(utterances).lines).map(({speaker,content,note})=>({speaker,text:content,tag:!!note}));
  const doc=new TextDecoder().decode(buildDocx({title:'תמליל',meta:[],paras,header:'',footer:''}));
  const a=doc.indexOf('לבחון את הנושא,</w:t>'),b=doc.indexOf('(מדברים יחד)</w:t>'),c=doc.indexOf('כבר בדקנו.</w:t>'),d=doc.indexOf('לפני שאנחנו מקבלים החלטה סופית.</w:t>');
  assert.ok(a>=0&&a<b&&b<c&&c<d);
  const noteParagraph=doc.slice(doc.lastIndexOf('<w:p>',b),doc.indexOf('</w:p>',b));
  assert.ok(!noteParagraph.includes('רונית:')&&!noteParagraph.includes('דני:'));
});

test('כללי מילים בעבודה קיימת אינם פועלים על הערת חפיפה מבנית',()=>{
  const p={textContent:PLAIN_OVERLAP_NOTE,querySelector:()=>null};
  const result=planRules({querySelectorAll:()=>[p]},{rules:[],settings:{},onlyRules:true});
  assert.deepEqual(result,{nodes:[],changes:[]});
});
test('סימון חפיפה מותאם אישית בעבודה קודמת אינו נכנס להשוואת הלמידה',()=>{
  const params={crossText:'(אי אפשר לשמוע בגלל חפיפה)'};
  assert.equal(contentOfText(`רונית: כן.
(אי אפשר לשמוע בגלל חפיפה)
דני: לא.`,params),'כן. לא.');
});
