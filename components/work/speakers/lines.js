// שורות הדוברים של התמליל, כפי שכל שלב בזיהוי הדוברים צריך אותן (דגימת קול, זיהוי חכם). קוראות מה-DOM של העורך.
import {spOf,bodyText,isVerified,isUnsure} from '../dom.js';

export const spParas=ed=>[...ed.current.querySelectorAll('p')].filter(p=>spOf(p));
const tOf=p=>p.dataset.t!=null&&p.dataset.t!==''?+p.dataset.t:null;
const nameOf=p=>spOf(p).textContent.replace(/:\s*$/,'');
// לדגימת קול
export const sampLines=ed=>spParas(ed).map(p=>({speaker:nameOf(p),man:!!p.dataset.spman,ver:isVerified(p),chk:!!p.dataset.spchk||isUnsure(p),t:tOf(p),text:bodyText(p).trim()}));
// לזיהוי חכם / זיהוי מחדש
export const smartLines=ed=>spParas(ed).map(p=>({speaker:nameOf(p),man:!!p.dataset.spman,ver:isVerified(p),unsure:isUnsure(p),content:bodyText(p).trim(),t:tOf(p)}));
