// מעדכן את tests/engine.snapshot.json לפלט הנוכחי. להריץ רק אחרי שינוי כלל מכוון
import * as E from '../lib/engine.js';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('./params.test.js',import.meta.url),'utf8');
const SAMPLE=src.match(/const SAMPLE=`([^`]*)`/)[1];
const a=E.runPipeline(SAMPLE,{opts:{},year:'2026',kwText:E.DEFAULT_KW});
fs.writeFileSync(new URL('./engine.snapshot.json',import.meta.url),JSON.stringify({lines:a.lines.map(({t,...l})=>l),report:a.report},null,1));
console.log(a.lines.map(l=>E.stripAll(l.content)).join('\n'));
