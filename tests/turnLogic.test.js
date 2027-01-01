import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTurnLogic} from '../lib/turnLogic.js';
const L=t=>t.map(x=>({content:x}));
const R=ps=>ps.map(p=>p==null?null:{p,sure:true,why:''});
test('short paragraph between two of the same person is flagged; with two people it switches to the other',()=>{
  const lines=L(['אני חושבת שצריך לבדוק את כל הנתונים לפני ההחלטה','כן','ואז נוכל להמשיך הלאה בשקט ובלי לחץ']);
  const r=R([0,0,0]);applyTurnLogic(lines,r,2);
  assert.equal(r[1].p,1);assert.equal(r[1].sure,false);assert.ok(r[1].why.includes('קצרה'));
  const r3=R([0,0,0]);applyTurnLogic(lines,r3,3);
  assert.equal(r3[1].p,0);assert.equal(r3[1].sure,false);   // בשלושה אנשים ומעלה לא מנחשים מי
});
test('floor handoff makes the next paragraph a different speaker',()=>{
  const lines=L(['ואני רוצה לשמוע גם מה דעתך בנושא הזה, בבקשה','אני מסכימה עם הכול ורוצה להוסיף נקודה אחת חשובה']);
  const r=R([0,0]);applyTurnLogic(lines,r,2);assert.equal(r[1].p,1);assert.equal(r[1].sure,false);
});
test('verified, manual and sheet paragraphs are never changed; long paragraphs are not short',()=>{
  const lines=L(['אני חושבת שצריך לבדוק את כל הנתונים','כן','ואז נוכל להמשיך הלאה']);
  const r=R([0,0,0]);r[1].ver=true;applyTurnLogic(lines,r,2);assert.equal(r[1].p,0);assert.equal(r[1].sure,true);
  const lines2=L(['א ב ג','זה משפט ארוך יותר משלוש מילים','ד ה ו']);
  const r2=R([0,0,0]);const o=applyTurnLogic(lines2,r2,2);assert.equal(o.short,0);
});
test('a plain question only flags, it does not switch the speaker',()=>{
  const lines=L(['האם זה באמת כך?','אני חושבת שכן ורוצה להסביר למה זה כך']);
  const r=R([0,0]);applyTurnLogic(lines,r,2);assert.equal(r[1].p,0);assert.equal(r[1].sure,false);
});
