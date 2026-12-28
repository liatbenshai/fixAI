import test from 'node:test';
import assert from 'node:assert/strict';
import {parseChat,voiceMessages,matchWorks,buildChatParas,fileKey,dayLabel} from '../lib/whatsappChat.js';

const ANDROID=`28.12.2026, 09:15 - ההודעות והשיחות מוצפנות מקצה לקצה.
28.12.2026, 09:16 - דנה: שלום
מה שלומך?
28.12.2026, 09:17 - דנה: PTT-20261228-WA0001.opus (קובץ מצורף)
28.12.2026, 09:20 - יוסי: ‎<מצורף: PTT-20261228-WA0002.opus>
29.12.2026, 08:00 - יוסי: IMG-20261229-WA0003.jpg (קובץ מצורף)`;
const IOS=`[28/12/2026, 09:17:05] דנה: ‎<attached: 00000123-PTT-20261228-WA0001.opus>
[28/12/2026, 09:18:00] יוסי: audio omitted`;
const US=`12/28/26, 9:17 PM - Dan: hi
12/29/26, 12:05 AM - Dan: bye`;

test('אנדרואיד: הודעות, המשך שורה, מערכת, הקלטות', () => {
  const {messages:m,dayFirst}=parseChat(ANDROID);
  assert.equal(dayFirst,true);
  assert.equal(m.length,5);
  assert.equal(m[0].system,true);
  assert.equal(m[1].text,'שלום\nמה שלומך?');
  assert.equal(m[2].audio,true);assert.equal(m[2].file,'PTT-20261228-WA0001.opus');
  assert.equal(m[3].audio,true);
  assert.equal(m[4].audio,false);assert.equal(m[4].file,'IMG-20261229-WA0003.jpg');
  assert.equal(voiceMessages(m).length,2);
  assert.equal(m[2].date,'2026-12-28');assert.equal(m[2].time,'09:17');
});
test('אייפון והקלטה שנשמטה', () => {
  const {messages:m}=parseChat(IOS);
  assert.equal(m[0].audio,true);assert.equal(m[1].omittedAudio,true);
  assert.equal(fileKey(m[0].file),'ptt-20261228-wa0001');
});
test('פורמט אמריקאי חודש ראשון, AM/PM', () => {
  const {messages:m,dayFirst}=parseChat(US);
  assert.equal(dayFirst,false);
  assert.equal(m[0].date,'2026-12-28');assert.equal(m[0].time,'21:17');
  assert.equal(m[1].date,'2026-12-29');assert.equal(m[1].time,'00:05');
});
test('התאמה לעבודות לפי שם קובץ ושיבוץ ידני', () => {
  const {messages:m}=parseChat(ANDROID+'\n'+IOS);
  const works=[{id:'w1',name:'x',meta:{audioName:'PTT-20261228-WA0001.mp3'}},{id:'w2',name:'PTT-20261228-WA0002',meta:{}}];
  const mt=matchWorks(m,works);
  assert.equal(mt.get(2),'w1');assert.equal(mt.get(3),'w2');assert.equal(mt.get(5),'w1');
  assert.equal(mt.has(6),false);
  assert.equal(matchWorks(m,works,{6:'w2'}).get(6),'w2');
  assert.equal(matchWorks(m,works,{2:''}).has(2),false);
});
test('בניית פסקאות: הודעות רגילות כמו שהן ותמליל במקום ההקלטה', () => {
  const {messages:m}=parseChat(ANDROID);
  const tr=new Map([[2,{paras:[{speaker:'דובר 1',text:'היי, זה התמליל.'},{speaker:'דובר 1',text:'עוד פסקה.'}]}]]);
  const {paras,missing}=buildChatParas(m,tr);
  assert.equal(paras[0].tag,true);assert.equal(paras[0].text,dayLabel('2026-12-28'));
  assert.equal(paras[0].text,'יום שני, 28.12.2026');
  const t=paras.map(p=>(p.speaker?p.speaker+':':'')+p.text);
  assert.ok(t.includes('דנה:09:16 שלום'));
  assert.ok(t.includes('דנה:היי, זה התמליל.'));
  assert.ok(t.includes('מה שלומך?'));
  assert.ok(t.some(x=>x.includes('הקלטה קולית ללא תמליל: PTT-20261228-WA0002.opus')));
  assert.equal(missing.length,1);
  assert.ok(paras.some(p=>p.text==='-סוף ההקלטה-'));
  // התמליל לא מכיל את שם הקובץ, והתמונה נשארת כמו שהיא
  assert.ok(t.some(x=>x.includes('IMG-20261229-WA0003.jpg (קובץ מצורף)')));
  assert.equal(buildChatParas(m,tr,{system:false}).paras.some(p=>/מוצפנות/.test(p.text)),false);
});
test('כמה דוברים בהקלטה: שמות מהתמליל', () => {
  const {messages:m}=parseChat(ANDROID);
  const tr=new Map([[2,{paras:[{speaker:'א',text:'ל'},{speaker:'ב',text:'מ'}]}]]);
  const {paras}=buildChatParas(m,tr);
  assert.ok(paras.some(p=>p.speaker==='ב'&&p.text==='מ'));
});
