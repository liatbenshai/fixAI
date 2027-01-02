import test from 'node:test';
import assert from 'node:assert/strict';
import {terminalCut,normalizeInterruptedEnding,outsideExplicitCuts,withoutTerminalCut} from '../lib/speakerV2/cutFormat.js';
import {cutCompletion,sameCutSuggestion} from '../lib/speakerV2/cutCompletion.js';
import {runPipeline,stripAll} from '../lib/engine.js';
import {learnFromPair,ruleKey} from '../lib/learn.js';
import {buildEvidenceReview} from '../lib/speakerV2/evidenceReview.js';
import {planRules} from '../lib/applyRules.js';
import {planCutEdit,applyCutEdit} from '../components/work/speakers/cutEdit.js';

const raw=ending=>`רונית: (0:10) אני רוצה לבחון את ${ending}
דני: (0:12) [crosstalk] כבר בדקנו.
רונית: (0:14) את הנושא מחדש.`;
const corrected=(ending,cfg={})=>runPipeline(raw(ending),{opts:{},...cfg}).lines[0].content;
const lines=(ending='הנוש-,',resumed='את הנושא מחדש.',ver=true)=>[
  {speaker:'רונית',text:'אני רוצה לבחון את '+ending,t:10,ver,overlap:'near-marked'},
  {speaker:'דני',text:'כבר בדקנו.',t:12,ver:true,overlap:'near-marked'},
  {speaker:'רונית',text:resumed,t:14,ver}
];
const dictionary=w=>w==='הנושא'?true:w==='הנוש'?false:null;

test('קטיעה מפורשת מסתיימת במקף ופסיק, מילה שלמה עם פסיק בלבד',()=>{
  assert.equal(corrected('הנוש-,'),'אני רוצה לבחון את הנוש-,');
  assert.equal(corrected('הנושא,'),'אני רוצה לבחון את הנושא,');
  assert.equal(corrected('הנושא —'),'אני רוצה לבחון את הנושא,');
  assert.equal(corrected('הנוש--'),'אני רוצה לבחון את הנוש-,');
  assert.equal(corrected('הנוש- ,'),'אני רוצה לבחון את הנוש-,');
});
test('מקף צמוד אינו הוכחה למילה שלמה גם כאשר היא קיימת במילון',()=>{
  assert.equal(normalizeInterruptedEnding('הנושא-'),'הנושא-,');
  assert.equal(normalizeInterruptedEnding('הנושא-,'),'הנושא-,');
  assert.equal(normalizeInterruptedEnding('הנושא.'),'הנושא.');
});
test('מזהים קטיעה רק בסוף פסקה, ולא מקף בתוך מילה או סימון פסיק בלבד',()=>{
  assert.deepEqual(terminalCut('את הנוש-, '),{stem:'הנוש',from:'הנוש-,',at:3});
  assert.equal(terminalCut('ב-60'),null);assert.equal(terminalCut('הנושא,'),null);
  assert.equal(terminalCut('הנוש-, כן'),null);
});
test('המנגנונים הקיימים אינם מוחקים או משלימים את הקטיעה המפורשת',()=>{
  const r=runPipeline(raw('הנוש-,'),{opts:{},alwaysRules:[{find:'הנוש',replace:'הנושא',word:true}],
    learnFn:s=>s.replaceAll('הנוש','טעות'),punctFn:s=>s.replaceAll('-,',',')});
  assert.equal(stripAll(r.lines[0].content),'אני רוצה לבחון את הנוש-,');
});
test('הגנת החלק הקטוע אינה מונעת תיקון רגיל לפניו או אחרי כן',()=>{
  const s='שגיא הנוש-, שגיא\nשגיא הנוש-';
  assert.equal(outsideExplicitCuts(s,p=>p.replaceAll('שגיא','נכון').replaceAll('הנוש','הנושא')),'נכון הנוש-, נכון\nנכון הנוש-');
  assert.equal(withoutTerminalCut('שגיא הנוש-,',p=>p.replaceAll('שגיא','נכון').trim()),'נכון הנוש-,');
});
test('מילה מלאה בהמשך אותו דובר אחרי התערבות מספקת רמז להשלמת אות אחת',()=>{
  const input=lines(),original=structuredClone(input),c=cutCompletion(input,0,dictionary);
  assert.equal(c.from,'הנוש-,');assert.equal(c.to,'הנושא,');assert.equal(c.kind,'completion');
  assert.equal(c.source,2);assert.equal(c.verified,true);assert.deepEqual(c.clip,{a:10,b:14});
  assert.deepEqual(input,original);
});
test('מילה מלאה שחזרה בדיוק מאפשרת הצעה נפרדת להסרת מקף בלבד',()=>{
  const c=cutCompletion(lines('הנושא-,'),0,dictionary);
  assert.equal(c.to,'הנושא,');assert.equal(c.kind,'whole');
});
test('שמות לא מאומתים מאפשרים רק רמז מוצג, בלי קביעת ודאות',()=>{
  const c=cutCompletion(lines('הנוש-,','את הנושא מחדש.',false),0,dictionary);
  assert.equal(c.verified,false);
});
test('מילון לבדו, המשך אצל דובר אחר, או ריבוי אפשרויות אינם מספיקים',()=>{
  assert.equal(cutCompletion(lines('הנוש-,','נבדוק עכשיו.'),0,dictionary),null);
  const different=lines();different[2].speaker='יעל';
  assert.equal(cutCompletion(different,0,dictionary),null);
  assert.equal(cutCompletion(lines('הנוש-,','הנושא הנושך.'),0,()=>null),null);
  assert.equal(cutCompletion(lines('הנוש-,','הנושאים רבים.'),0,()=>null).to,'הנושאים,');
  assert.equal(cutCompletion(lines('הנוש-,','(הנושא) לא.'),0,()=>null),null);
  assert.equal(cutCompletion(lines('הנוש-,','הנושא-,'),0,()=>null),null);
});
test('ספק בדובר או זמן בלתי אמין מבטלים הצעה',()=>{
  for(const patch of [{t:100},{t:12},{t:null},{chk:true},{speaker:'דובר לא מזוהה 1'}]){
    const input=lines();Object.assign(input[2],patch);
    assert.equal(cutCompletion(input,0,dictionary),null);
  }
  const input=lines();delete input[0].overlap;
  assert.equal(cutCompletion(input,0,dictionary),null);
});
test('מילה שקיימת במילון בפני עצמה אינה מורחבת אוטומטית למילה אחרת',()=>{
  assert.equal(cutCompletion(lines(),0,()=>true),null);
});
test('סקירת החפיפות ללא API מציעה השלמה ולא משנה או משייכת מחדש',()=>{
  const input=lines(),out=buildEvidenceReview(input,{rows:[]},[{name:'דני'},{name:'רונית'}],[],null,{onlyOverlap:true});
  assert.equal(out[0].cut.to,'הנושא,');assert.deepEqual(out[0].options,[]);
  assert.equal(input[0].text,'אני רוצה לבחון את הנוש-,');
});
test('שינוי בראיית ההמשך פוסל את ההצעה הקודמת',()=>{
  const before=cutCompletion(lines(),0,dictionary),after=cutCompletion(lines('הנוש-,','על הנושא היום.'),0,dictionary);
  assert.equal(sameCutSuggestion(before,after),false);
  assert.equal(sameCutSuggestion(before,before),true);
});
test('השלמת קטיעה אינה מתורגמת לכלל החלפת מילים גורף',()=>{
  const r=learnFromPair('אני רוצה את הנוש-, עכשיו','אני רוצה את הנושא, עכשיו');
  assert.deepEqual(r.candidates,[]);
  const k=ruleKey('הנוש','הנושא');
  assert.equal(learnFromPair('זה הנוש-,','זה הנוש-,',[{wrong:'הנוש',right:'הנושא'}]).kept[k],undefined);
});
test('תיקון כתיב רגיל עדיין נלמד במקומות ללא סימון קטיעה',()=>{
  const r=learnFromPair('צריך לבדוק את הטאביה עכשיו','צריך לבדוק את הטעיה עכשיו');
  assert.ok(r.candidates.length>0);
});
function fakePara(text,{marked=false}={}){
  let replaced=null;
  const doc={
    createTreeWalker:()=>{let i=0;return {nextNode:()=>i++?null:node};},
    createDocumentFragment:()=>({parts:[],append(...nodes){this.parts.push(...nodes);}}),
    createTextNode:data=>({data}),
    createElement:()=>({dataset:{}})
  };
  const node={data:text,ownerDocument:doc,parentElement:{closest:()=>marked?{}:null},parentNode:{replaceChild:frag=>{replaced=frag.parts;}}};
  return {p:{ownerDocument:doc},node,getResult:()=>replaced};
}
test('אישור נקודתי משנה רק את המילה והפסיק ומסמן את המקור',()=>{
  const {p,getResult}=fakePara(' אני רוצה, אה, את הנוש-,  ');
  const plan=planCutEdit(p,{from:'הנוש-,',to:'הנושא,'});assert.ok(plan);
  assert.equal(applyCutEdit(plan),true);
  const result=getResult();assert.equal(result[0].data,' אני רוצה, אה, את ');
  assert.equal(result[1].textContent,'הנושא,');assert.equal(result[1].className,'spf');
  assert.equal(result[1].dataset.cutFrom,'הנוש-,');assert.equal(result[2].data,'  ');
});
test('טקסט שהשתנה, תגית שסומנה בעבר או החלפה שאינה המשך למילה אינם נדרסים',()=>{
  const {p,node,getResult}=fakePara('את הנוש-,');
  const plan=planCutEdit(p,{from:'הנוש-,',to:'הנושא,'});node.data='את הנושא.';
  assert.equal(applyCutEdit(plan),false);assert.equal(getResult(),null);
  assert.equal(planCutEdit(fakePara('את הנוש-,',{marked:true}).p,{from:'הנוש-,',to:'הנושא,'}),null);
  assert.equal(planCutEdit(fakePara('את הנוש-,').p,{from:'הנוש-,',to:'התקציב,'}),null);
});

test('החלת כללי מילון בעבודה פתוחה אינה מציעה להחליף חלק מילה קטוע',()=>{
  const node={data:'את הנוש-,',parentElement:null,nextSibling:null,previousSibling:null};
  const p={textContent:'רונית: את הנוש-,',querySelector:()=>({}),children:[node]};
  const root={querySelectorAll:()=>[p]},settings={},rules=[{source:'manual',wrong:'הנוש',right:'הנושא',word:true}];
  const doc=globalThis.document,filter=globalThis.NodeFilter;
  try{
    globalThis.NodeFilter={SHOW_TEXT:4};
    globalThis.document={createTreeWalker(el){let i=0;return {nextNode:()=>el.children[i++]||null};}};
    assert.equal(planRules(root,{rules,settings,onlyRules:true}).changes.length,0);
    node.data='את הנוש.';
    assert.equal(planRules(root,{rules,settings,onlyRules:true}).changes.length,1);
  }finally{
    if(doc===undefined)delete globalThis.document;else globalThis.document=doc;
    if(filter===undefined)delete globalThis.NodeFilter;else globalThis.NodeFilter=filter;
  }
});

test('השלמה של יותר מאות אחת אפשרית כאשר בהמשך יש מילה מלאה יחידה מתאימה',()=>{
  const input=lines('ההצ-,','להעלות את ההצעה מחדש.');
  const c=cutCompletion(input,0,()=>null);
  assert.equal(c.from,'ההצ-,');assert.equal(c.to,'ההצעה,');
  const {p,getResult}=fakePara('את ההצ-,');
  assert.equal(applyCutEdit(planCutEdit(p,c)),true);
  assert.equal(getResult()[1].textContent,'ההצעה,');
});
test('השלמות באורכים שונים מתחרות זו בזו ולא נבחרת אחת לפי אורכה',()=>{
  assert.equal(cutCompletion(lines('ההצ-,','ההצעה, ההצבעה.'),0,()=>null),null);
  assert.equal(cutCompletion(lines('ההצ-,','אין מילה מתאימה.'),0,()=>null),null);
});
