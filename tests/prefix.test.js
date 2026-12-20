// תיקון של מילה חל גם עם תחיליות. הרצה: npm test
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import {setDict,isWord,isOk} from '../lib/hebDict.js';
import {normRule,markTexts} from '../lib/prefix.js';
import {runPipeline,stripAll} from '../lib/engine.js';
import {learnFromPair,makeLearnFn,ruleKey} from '../lib/learn.js';

setDict(fs.readFileSync(new URL('../public/he-words.txt',import.meta.url),'utf8'));
const run=(raw,alwaysRules,learnFn)=>stripAll(runPipeline('Speaker 1: (0:03) : '+raw,{opts:{},params:{},year:'2026',speakerMap:{},genderMap:{},alwaysRules,learnFn}).lines[0].content);

test('normRule strips a shared prefix but not a real initial letter',()=>{
  assert.deepStrictEqual(normRule('בירייה רחבה','ביריעה רחבה'),{wrong:'ירייה רחבה',right:'יריעה רחבה',prefix:'ב'});
  assert.strictEqual(normRule('מקום','מקומות').prefix,'');   // מ היא חלק מהמילה
  assert.strictEqual(normRule('בית','בני').prefix,'');       // קצר מדי
});

test('manual rule applies to prefixed forms and keeps the prefix',()=>{
  const rules=[{find:'בירייה רחבה',replace:'ביריעה רחבה',word:true}];
  const out=run('נכתב בירייה רחבה, ירייה רחבה, לירייה רחבה, ושבירייה רחבה וגם הירייה רחבה.',rules);
  assert.match(out,/ביריעה רחבה, יריעה רחבה, ליריעה רחבה, ושביריעה רחבה וגם היריעה רחבה/);
});

test('manual rule does not touch other words or short words with a different meaning',()=>{
  const out=run('הירייה נשמעה. מים וים.',[{find:'ים',replace:'ימה',word:true}]);
  assert.match(out,/מים/);                        // מים אינה ים
  assert.match(out,/ימה/);                        // ים בלי תחילית כן
  assert.doesNotMatch(run('הירייה נשמעה',[{find:'ירייה רחבה',replace:'יריעה רחבה',word:true}]),/יריעה/);
  assert.doesNotMatch(run('בירייהX רחבה',[{find:'ירייה רחבה',replace:'יריעה רחבה',word:true}]),/יריעה/);
});

test('learning from a prefixed fix is stored on the base word and applies to every prefix',()=>{
  const base='הוא ירה בירייה רחבה בשטח.';
  const L=learnFromPair(base,'הוא ירה ביריעה רחבה בשטח.',[]);
  const c=L.candidates.find(x=>x.wrong==='ירייה');
  assert.ok(c,'normalized to the base form');
  assert.strictEqual(c.right,'יריעה');
  const rule={id:'r',wrong:c.wrong,right:c.right,fixed:3,kept:0,mode:'learn',source:'edit',contexts:{}};
  assert.strictEqual(L.candidates.length,1);
  const fn=makeLearnFn([rule],undefined,{isWord,isOk});
  const out=stripAll(fn('ירייה רחבה, בירייה רחבה, לירייה רחבה, וכירייה רחבה. ירייה צרה, מירייה.',{auto:0,flag:0}));
  assert.match(out,/יריעה רחבה, ביריעה רחבה, ליריעה רחבה, וכיריעה רחבה\. יריעה צרה, מיריעה/);
});

test('a legacy rule saved with a prefix also fixes the other forms',()=>{
  const rule={id:'r',wrong:'בירייה רחבה',right:'ביריעה רחבה',fixed:3,kept:0,mode:'learn',source:'edit',contexts:{}};
  const fn=makeLearnFn([rule],undefined,{isWord,isOk});
  const out=stripAll(fn('לירייה רחבה וירייה רחבה',{auto:0,flag:0}));
  assert.match(out,/ליריעה רחבה ויריעה רחבה/);
});

test('markTexts keeps the prefix when reverting or replacing',()=>{
  assert.deepStrictEqual(markTexts('ליריעה רחבה','בירייה רחבה','ביריעה רחבה',true),{wrong:'לירייה רחבה',right:'ליריעה רחבה',pfx:'ל'});
});
