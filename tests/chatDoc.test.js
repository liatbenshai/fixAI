import test from 'node:test';
import assert from 'node:assert/strict';
import {parseChat,fileKey} from '../lib/whatsappChat.js';
import {chatRows,chatBodyXml,splitParts,partName,assignMedia,vcardLine,transcriptLines} from '../lib/chatDoc.js';
import {seedHtml,transcriptsFromParas,markText} from '../lib/chatSeed.js';

const CHAT=`8.7.2025, 18:33 - מורדי: CCF_001918 (1).pdf (קובץ מצורף)
8.7.2025, 18:49 - מ.י: IMG-20250708-WA0074.jpg (קובץ מצורף)
על חשבון הדירה
13.7.2025, 16:37 - מ.י: שבוע מבורך
מה נשמע?
13.7.2025, 17:00 - מ.י: PTT-20250713-WA0045.opus (קובץ מצורף)
13.7.2025, 17:05 - מורדי: PTT-20250713-WA0046.opus (קובץ מצורף)
20.7.2025, 10:17 - מ.י: ליאורי.vcf (קובץ מצורף)`;

test('שורות הטבלה בפורמט הדוגמה', () => {
  const {messages:m}=parseChat(CHAT);
  const tr=new Map([[fileKey('PTT-20250713-WA0045.opus'),{dur:15,paras:[{speaker:'דובר 1',text:'מורדי, שלום.'},{speaker:'דובר 1',text:'ביי.'}]}]]);
  const files=new Map([[fileKey('ליאורי.vcf'),{text:'איש קשר: ליאורי, 052-535-3324'}]]);
  const {rows,missing}=chatRows(m,tr,files);
  assert.equal(rows.length,6);
  assert.deepEqual([rows[0].date,rows[0].time,rows[0].sender,rows[0].file],['8.7.2025','18:33','מורדי','CCF_001918 (1).pdf']);
  assert.deepEqual(rows[1].paras.map(p=>p.text),['על חשבון הדירה']);
  assert.deepEqual(rows[2].paras.map(p=>p.text),['שבוע מבורך','מה נשמע?']);
  assert.deepEqual(rows[3].paras.map(p=>p.text),['אורך ההקלטה: 00:00:15','תמלול: מורדי, שלום. ביי.']);
  assert.equal(rows[3].voice,true);assert.equal(rows[3].file,'PTT-20250713-WA0045.opus');
  assert.equal(missing.length,1);assert.equal(rows[4].paras[0].text,'[הקלטה קולית ללא תמליל]');
  assert.equal(rows[5].paras[0].text,'איש קשר: ליאורי, 052-535-3324');
});
test('כמה דוברים בהקלטה: שורה לכל פסקה', () => {
  assert.deepEqual(transcriptLines([{speaker:'א',text:'ל'},{speaker:'ב',text:'מ'}],'א'),['א: ל','ב: מ']);
});
test('חלוקה לחלקים, שמות וקובץ איש קשר', () => {
  const rows=Array.from({length:10},(_,i)=>i);
  assert.deepEqual(splitParts(rows,4).map(p=>p.length),[4,4,2]);
  assert.equal(splitParts(rows,0).length,1);
  assert.equal(partName('צאט WhatsApp עם מורדי',1,5),'צאט WhatsApp עם מורדי - חלק 1 מתוך 5');
  assert.equal(partName('x',1,1),'x');
  assert.equal(vcardLine('BEGIN:VCARD\nFN:ליאורי\nTEL;CELL:052-535-3324\nEND:VCARD'),'איש קשר: ליאורי, 052-535-3324');
});
test('XML: כותרות, טבלה בת 5 עמודות והמשך בחלק הבא', () => {
  const {messages:m}=parseChat(CHAT);
  const {rows}=chatRows(m,new Map(),new Map());
  const x=chatBodyXml(rows,{fileName:'צ\'אט WhatsApp עם מורדי',participants:'מורדי, מאיר'},1,5);
  assert.ok(x.includes('משתתפים: מורדי, מאיר'));assert.ok(x.includes('פלטפורמה: WhatsApp'));
  assert.ok(x.includes('המשך בחלק 2 מתוך 5'));assert.ok(x.includes('<w:tblHeader/>'));assert.equal((x.match(/<w:gridCol/g)||[]).length,5);
  assert.equal(chatBodyXml(rows,{fileName:'x',participants:''},5,5).includes('המשך בחלק'),false);
  const doc=new DOMParserLike(x);assert.ok(doc);
});
function DOMParserLike(x){return x.split('<w:tr>').length===8;}   // כותרת + 6 שורות
test('תמונה: מזהה בקובץ', () => {
  const rows=[{img:{data:new Uint8Array([1]),ext:'jpg',w:100,h:200},paras:[],date:'',time:'',sender:'',file:''}];
  const media=assignMedia(rows);
  assert.equal(media[0].name,'chatimg1.jpeg');assert.equal(rows[0].img.rid,'rIdChatImg1');
  assert.ok(chatBodyXml(rows,{fileName:'',participants:''}).includes('r:embed="rIdChatImg1"'));
});
test('עבודה רציפה: סימונים ותמלול בין הסימונים', () => {
  const notes=[{n:1,file:'PTT-20250713-WA0045.opus',sender:'מ.י',date:'2025-07-13',time:'17:00',start:0,dur:15},{n:2,file:'PTT-20250713-WA0046.opus',sender:'מורדי',date:'2025-07-13',time:'17:05',start:16.5,dur:6}];
  const h=seedHtml(notes,[{name:'מ.י',color:'#c00'},{name:'מורדי',color:''}]);
  assert.ok(h.includes('class="tagline"')&&h.includes(markText(notes[0])));
  const paras=[{tag:true,text:markText(notes[0])},{speaker:'מ.י',text:'שלום'},{speaker:'מ.י',text:'ביי'},{tag:true,text:markText(notes[1])},{speaker:'מורדי',text:''},{speaker:'מורדי',text:'הי'}];
  const tr=transcriptsFromParas(paras,notes);
  assert.deepEqual(tr.get(fileKey(notes[0].file)).paras.map(p=>p.text),['שלום','ביי']);
  assert.equal(tr.get(fileKey(notes[1].file)).dur,6);
  assert.deepEqual(tr.get(fileKey(notes[1].file)).paras.map(p=>p.text),['הי']);
});
