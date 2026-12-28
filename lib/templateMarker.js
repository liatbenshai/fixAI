import {all,boldRPr,mkPara,mkRun,pPrOf,paraText,rPrOf,runsOf,textOf} from './templateDom.js';
import {mkHeading} from './templateSample.js';
// מקום התמליל בדף ({{תמליל}}) ורשימת הדוברים. הועבר מ-template.js בלי שינוי.
/* מקום התמליל בדף:
   "דובר:<Tab>{{תמליל}}" או "דובר: {{תמליל}}" (באותה שורה, עם הרווח או הטאב שבדף),
   או שתי שורות: "דובר:" ואחריה פסקה עם {{תמליל}} בלבד (שם הדובר בשורה משלו).
   {{שם מלא}} במקום שם הדובר: בתמליל יופיע השם המלא והתפקיד */
export const BIDI=/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
export const MARK_RE=/(?:\{\{|\}\})\s*תמליל\s*(?:\}\}|\{\{)/;
export const isMarkP=p=>MARK_RE.test(textOf(p).replace(BIDI,''));  // }}תמליל{{ = {{תמליל}} שהוקלד מימין לשמאל
export const FULL_RE=/\{\{\s*שם מלא\s*\}\}/;
export function markerMode(paras,mark){
  const t=paraText(mark);
  const i=t.search(/\{\{\s*תמליל/);
  const pre=t.slice(0,i);
  const m=pre.match(/^([^\t]{1,60}):([ \t]+)$/);
  if(m)return {kind:'inline',sep:/\t/.test(m[2])?'\t':' ',full:FULL_RE.test(m[1])};
  if(!pre.trim()){
    const k=paras.indexOf(mark);
    let j=k-1;while(j>=0&&!paraText(paras[j]).trim())j--;
    const pt=j>=0?paraText(paras[j]).trim():'';
    if(j>=0&&j>=k-2&&/^[^\t]{1,60}:$/.test(pt))return {kind:'two',spP:paras[j],full:FULL_RE.test(pt)};
  }
  return null;
}
export function buildAtMarker(dom,mark,opts,mode){
  mode=mode||{kind:'inline',sep:'\t'};
  const rs=runsOf(mark);
  const hasT=r=>all(r,'t').length&&textOf(r).trim();
  const textRun=rs.find(r=>/תמליל/.test(textOf(r)))||rs.find(r=>/\{\{/.test(textOf(r)))||[...rs].reverse().find(r=>all(r,'t').length);
  const spkRun=mode.kind==='two'?runsOf(mode.spP).find(hasT):rs.find(r=>hasT(r)&&r!==textRun&&!/תמליל/.test(textOf(r)));
  const tabRun=rs.find(r=>all(r,'tab').length);
  const P=pPrOf(mark),RS=rPrOf(spkRun),RX=rPrOf(textRun)||RS,RT=rPrOf(tabRun)||RS;
  const SP=mode.kind==='two'?pPrOf(mode.spP):P;
  const fo=opts.fullOf||{};
  const label=n=>(mode.full&&fo[n]?fo[n]:n)+':';
  const ins=n=>mark.parentNode.insertBefore(n,mark);
  opts.paras.forEach(p=>{
    if(p.blank){ins(mkPara(dom,P,[]));return;}
    if(p.h){ins(mkHeading(dom,p,opts._H));return;}
    if(p.tag){ins(mkPara(dom,P,[mkRun(dom,boldRPr(dom,RX),p.text)]));return;}
    if(mode.kind==='two'){
      if(p.speaker)ins(mkPara(dom,SP,[mkRun(dom,RS,label(p.speaker))]));
      ins(mkPara(dom,P,[mkRun(dom,RX,p.text)]));return;
    }
    if(p.speaker)ins(mkPara(dom,P,mode.sep==='\t'?[mkRun(dom,RS,label(p.speaker)),mkRun(dom,RT,'\t'),mkRun(dom,RX,p.text)]
      :[mkRun(dom,RS,label(p.speaker)),mkRun(dom,RX,' '+p.text)]));
    else ins(mkPara(dom,P,mode.sep==='\t'?[mkRun(dom,RT,'\t'),mkRun(dom,RX,p.text)]:[mkRun(dom,RX,p.text)]));
  });
  if(mode.kind==='two')mode.spP.remove();
  mark.remove();
}

/* רשימת דוברים: פסקה (או כמה) עם {{שם דובר}} משוכפלת, שורה לכל דובר */
export const SPK_FIELD=/\{\{\s*(שם דובר|שם הדובר|דובר)\s*\}\}/;
export function fillSpeakerList(dom,speakers){
  const ps=all(dom,'p').filter(p=>SPK_FIELD.test(textOf(p)));
  if(!ps.length)return;
  const first=ps[0];
  (speakers.length?speakers:['']).forEach(name=>{
    const c=first.cloneNode(true);
    const ts=all(c,'t');const txt=ts.map(t=>t.textContent).join('').replace(new RegExp(SPK_FIELD.source,'g'),name);
    ts.forEach((t,i)=>{t.textContent=i===0?txt:'';t.setAttribute('xml:space','preserve');});
    first.parentNode.insertBefore(c,first);
  });
  ps.forEach(p=>p.remove());
}
