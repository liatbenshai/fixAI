import test from 'node:test';
import assert from 'node:assert/strict';
import {assignKnown} from '../lib/speakers.js';

const raw=`Speaker 1: (0:01) : שלום לכולם, אני חושבת שנתחיל.
Speaker 2: (0:05) : אני חושבת שכן.
Speaker 1: (0:09) : מעיין, מה דעתך על ההצעה?
Speaker 2: (0:12) : אני בעד. אני חושבת שזה טוב.
Speaker 1: (0:20) : תודה, מעיין.
Speaker 3: (0:25) : אפשר לשאול משהו?
Speaker 1: (0:30) : בטח.`;
const people=[{name:'מעיין',gender:'f'},{name:'רויטל',gender:'f'},{name:'דנה',gender:'f'}];

test('name comes from direct address, with the evidence line',()=>{
  const r=assignKnown(raw,people).find(x=>x.orig==='Speaker 2');
  assert.equal(r.name,'מעיין');
  assert.match(r.why,/פנו אליו בשם/);
});
test('gender alone never assigns a name',()=>{
  const r=assignKnown(raw,people);
  assert.equal(r.find(x=>x.orig==='Speaker 3').name,'');
  assert.equal(r.find(x=>x.orig==='Speaker 3').why,'');
  // כל הדוברות נשים, ועדיין אין שם בלי ראיה
  assert.equal(r.filter(x=>x.name).length<3,true);
});
test('no names given: nothing is predicted',()=>{
  const r=assignKnown(raw,[]);
  r.forEach(x=>assert.equal(x.name,''));
});

// דיון בבית הדין המשמעתי של הטכניון: פונים בשם באמצע המשפט, והרשימה כוללת תארים
const dis=`Speaker 1: (0:01) : בסדר. אז שלומית, בואי תסתכלי בבקשה על המסך. מפקד כיתה שמונה. את חתומה, נכון?
Speaker 2: (0:10) : כן, זו החתימה שלי.
Speaker 1: (0:20) : אז טל, את יכולה להציג לבית הדין את חוות העבודה שלך?
Speaker 3: (0:30) : בוודאי. הנה הממצאים.
Speaker 4: (0:40) : שנייה. אז רגע. מלי, שומעת אותנו אולי?
Speaker 5: (0:50) : כן, אני שומעת.`;
const nm=(raw,people,sp)=>assignKnown(raw,people).find(x=>x.orig===sp).name;
for(const [label,people] of [
  ['plain names',[{name:'שלומית חזות'},{name:'טל רוקח'},{name:'מלי קדוש'}]],
  ['names with titles',[{name:"גב' שלומית חזות"},{name:"גב' טל רוקח"},{name:"גב' מלי קדוש"}]],
]){
  test('address by first name mid-sentence ('+label+')',()=>{
    assert.equal(nm(dis,people,'Speaker 2'),people[0].name);
    assert.equal(nm(dis,people,'Speaker 3'),people[1].name);
    assert.equal(nm(dis,people,'Speaker 5'),people[2].name);
    // הפונה עצמו לא מקבל שם בלי ראיה
    assert.equal(nm(dis,people,'Speaker 1'),'');
    assert.equal(nm(dis,people,'Speaker 4'),'');
  });
}
test('address by title and last name',()=>{
  const r=`Speaker 1: (0:01) : גברת חזות, את יכולה להסביר?
Speaker 2: (0:05) : בוודאי.`;
  assert.equal(nm(r,[{name:"גב' שלומית חזות"},{name:'טל רוקח'}],'Speaker 2'),"גב' שלומית חזות");
});
test('first name shared by two people does not identify either',()=>{
  const r=`Speaker 1: (0:01) : אז טל, תסבירי.
Speaker 2: (0:05) : בוודאי.`;
  assert.equal(nm(r,[{name:'טל רוקח'},{name:'טל כהן'}],'Speaker 2'),'');
});
