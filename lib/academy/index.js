// כללי הפיסוק של האקדמיה ללשון העברית. כל כלל בקובץ משלו, ודלוק כברירת מחדל (כמו כל שאר האפשרויות: opts[id]!==false).
import * as spaceAfter from './spaceAfter.js';
import * as brackets from './brackets.js';
import * as repeated from './repeated.js';
import * as noCommaAlaa from './noCommaAlaa.js';
import * as commaAfterOpener from './commaAfterOpener.js';
import * as noPunctBeforeBracket from './noPunctBeforeBracket.js';
import * as range from './range.js';
import * as gershayim from './gershayim.js';
export {SUGGESTIONS} from './suggestions.js';
export const AUTO_RULES=[spaceAfter,brackets,repeated,noCommaAlaa,commaAfterOpener,noPunctBeforeBracket,range,gershayim];
// האפשרויות להגדרות: [id, שם, הסבר]
export const ACADEMY_OPTIONS=AUTO_RULES.map(r=>[r.id,'פיסוק אקדמיה: '+r.label,r.hint]);
export const applyAcademy=(s,on=()=>true)=>AUTO_RULES.reduce((t,r)=>on(r.id)?r.fix(t):t,s);
