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

// ---- תיאור דובר ותבניות שיחה ----
import {descHead,genderOfDesc,templateOf,guideOf} from '../lib/convTemplates.js';
const fam=`Speaker 1: (0:01) : שלומי, בוא הנה.
Speaker 2: (0:05) : מה קרה, אבא?
Speaker 1: (0:09) : שלומית, את שומעת אותו?
Speaker 3: (0:12) : כן, שלמה, אני שומעת.`;
const famPeople=[
  {name:'שלמה',desc:'אבא, מתגרש משלומית',role:'אבא'},
  {name:'שלומית',desc:'אישה, אמא של שלומי'},
  {name:'שלומי',desc:'הבן שלהם'}];
test('similar names (שלמה/שלומית/שלומי) are told apart, only by direct address',()=>{
  const r=assignKnown(fam,famPeople);
  assert.equal(r.find(x=>x.orig==='Speaker 2').name,'שלומי');
  assert.equal(r.find(x=>x.orig==='Speaker 3').name,'שלומית');
  assert.equal(r.find(x=>x.orig==='Speaker 1').name,'שלמה');   // אבא פנו אליו
});
test('a description alone never assigns a name',()=>{
  const r=assignKnown('Speaker 1: (0:01) : שלום.\nSpeaker 2: (0:03) : היי.',famPeople);
  r.forEach(x=>assert.equal(x.name,''));
});
test('description helpers',()=>{
  assert.equal(descHead('אבא של שלומי'),'אבא');
  assert.equal(descHead('הבן שלהם'),'הבן שלהם');
  assert.equal(genderOfDesc('גבר, מתגרש משלומית'),'m');
  assert.equal(genderOfDesc('אישה, אמא'),'f');
  assert.equal(genderOfDesc('מתגרש משלומית'),'');
  assert.equal(templateOf('דיון בבית משפט').id,'legal');
  assert.equal(templateOf('שיחה בין הורה לילד').id,'family');
  assert.ok(guideOf('phone').length>50);
});

test('floor passing, titles and self introduction count as evidence',()=>{
  const raw2=`Speaker 1: (0:01) : שמי דנה, ואני פותחת את הישיבה.
Speaker 2: (0:05) : נעבור עכשיו לרויטל.
Speaker 3: (0:09) : תודה, אני רוצה להתחיל.
Speaker 2: (0:15) : מר כהן, יש לך שאלה?
Speaker 4: (0:19) : כן, שאלה אחת.`;
  const r=assignKnown(raw2,[{name:'דנה לוי'},{name:'רויטל שפירא'},{name:'יוסי כהן'}]);
  const by=Object.fromEntries(r.map(x=>[x.orig,x.name]));
  assert.equal(by['Speaker 1'],'דנה לוי');
  assert.equal(by['Speaker 3'],'רויטל שפירא');
  assert.equal(by['Speaker 4'],'יוסי כהן');
  assert.equal(by['Speaker 2'],'');
});
test('a name mentioned in the third person is not an address',()=>{
  const r=assignKnown(`Speaker 1: (0:01) : רויטל אמרה שהיא תגיע.\nSpeaker 2: (0:05) : אוקיי.`,[{name:'רויטל'},{name:'דנה'}]);
  r.forEach(x=>assert.equal(x.name,''));
});

test('shared first name (two Yosefs) identifies nobody',()=>{
  const r=assignKnown(`Speaker 1: (0:05) : יוסף, מה העניינים?
Speaker 2: (0:07) : בסדר. אדיר נמצא איתנו על הקו.
Speaker 1: (0:13) : יוסף, אנחנו קיבלנו היום העברה.`,[{name:'יוסף בר לב'},{name:'עו"ד יוסף עטון'},{name:'אדיר חסיד'}]);
  assert.equal(r.find(x=>x.orig==='Speaker 2').name,'');
});
