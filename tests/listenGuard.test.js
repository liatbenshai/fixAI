// שומר שההאזנה לדוברים לפני העבודה לא תיעלם בשינוי עתידי (ליאת ביקשה פעמיים).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {recSummary} from '../lib/recSummary.js';

const raw=`Speaker 1: (0:03) : שלום לכולם ברוכים הבאים לישיבה היום נדבר על התקציב
Speaker 2: (0:20) : תודה רבה אני רוצה להתחיל עם הנושא הראשון בסדר היום
Speaker 1: (0:40) : כן בבקשה
Speaker 3: (1:10) : אני לא מסכים עם מה שנאמר כאן ולכן אבקש להצביע`;
const rows=[{orig:'Speaker 1',name:'דני',sure:false,why:'סדר',count:2},{orig:'Speaker 2',name:'',count:1},{orig:'Speaker 3',name:'',count:1}];

test('דובר לא מזוהה או חלש מקבל קטע שמיעה של עד 10 שניות', () => {
  const s=recSummary({raw,rows,names:[{name:'דני'},{name:'רות'}],duration:100});
  for(const kind of ['weak','unnamed']){
    const it=s.fixable.filter(i=>i.kind===kind);
    assert.ok(it.length>0,kind);
    it.forEach(i=>{assert.ok(i.sample,kind+' בלי קטע');assert.ok(i.sample.e-i.sample.t>=1&&i.sample.e-i.sample.t<=10.01);});
  }
});

test('הממשק עדיין מציג את כפתורי השמיעה והאישור', () => {
  const nw=fs.readFileSync(new URL('../components/NewWork.js',import.meta.url),'utf8');
  const rs=fs.readFileSync(new URL('../components/RecSummary.js',import.meta.url),'utf8');
  assert.match(nw,/<RecSummary[\s\S]*audioFile=/);
  assert.match(nw,/setShowSum\(true\)/);
  assert.match(nw,/<RowListenBtn/);
  assert.match(nw,/לאשר/);
  assert.match(rs,/ListenTargets/);
  assert.match(rs,/זה \{i\.name\}, לאשר/);
});

test('גם פסקאות שהזיהוי החכם לא בטוח בהן ניתנות לשמיעה בסיכום', () => {
  const nw=fs.readFileSync(new URL('../components/NewWork.js',import.meta.url),'utf8');
  const rs=fs.readFileSync(new URL('../components/RecSummary.js',import.meta.url),'utf8');
  assert.match(nw,/smartCheck=\{smartSum&&smartSum\.check\}/);
  assert.match(rs,/smartCheck\.slice\(0,15\)/);
});

test('כל שורה לא פתורה בסיכום מקבלת יעדי שמיעה, גם דובר חסר מהרשימה', () => {
  const s=recSummary({raw,rows,names:[{name:'דני'},{name:'רות'}],duration:100});
  const bad=s.fixable.filter(i=>['unnamed','weak','oneLine','absent'].includes(i.kind)&&!(i.listen&&i.listen.length));
  assert.deepEqual(bad.map(i=>i.id),[]);
  const ab=s.fixable.find(i=>i.kind==='absent');
  assert.ok(ab&&ab.listen.length>0);
  // כל יעד נושא קטע (או null, ואז הממשק מסביר, לא מעלים)
  s.fixable.forEach(i=>(i.listen||[]).forEach(t=>assert.ok('win' in t&&t.id)));
});

test('שורת הבעיה מציגה את יעדי השמיעה תמיד, בלי תלות בסוג הבעיה ובלי הקלטה', () => {
  const rs=fs.readFileSync(new URL('../components/RecSummary.js',import.meta.url),'utf8');
  const rl=fs.readFileSync(new URL('../components/RowListen.js',import.meta.url),'utf8');
  assert.match(rs,/<ListenTargets targets=\{i\.listen\}/);   // ב-row() עצמה, לא בכל סוג בנפרד
  assert.match(rs,/onPickAudio=\{onPickAudio\}/);
  assert.match(rl,/if\(!L\.can\)return[\s\S]*PickAudioBtn/);  // בלי הקלטה: כפתור טעינה, לא העלמה
});
