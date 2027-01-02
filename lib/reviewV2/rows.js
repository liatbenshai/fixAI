import {spOf,bodyText,isUnsure,isVerified} from '../../components/work/dom.js';
const markerLabels={'lrn-f':'מילה חשודה לפי הלמידה','lrn-a':'שינוי שהוחל לפי הלמידה',gen:'חשד בהתאמת זכר/נקבה',kw:'מילת מפתח'};
const exact=p=>p.dataset.t!=null&&p.dataset.t!==''&&Number.isFinite(+p.dataset.t)&&+p.dataset.t>=0;
export function readReviewRows({ps,ts,end},rules=[]){
  const byId=new Map(rules.map(r=>[String(r.id),r])),anyAnchor=ps.some(exact);
  return ps.map((p,i)=>{
    const b=spOf(p),speaker=b?b.textContent.replace(/:\s*$/,'').trim():'';
    const marks=[...p.querySelectorAll('mark.lrn-f,mark.lrn-a,mark.gen,mark.kw')].flatMap(m=>{
      const kind=Object.keys(markerLabels).find(k=>m.classList.contains(k));if(!kind)return [];
      const rule=byId.get(String(m.dataset.id));
      const detail=[m.dataset.fix?'חלופה: '+m.dataset.fix:'',rule?.wrong&&rule?.right?'כלל: '+rule.wrong+' ← '+rule.right:'',m.dataset.ctx?'הקשר: '+m.dataset.ctx:''].filter(Boolean).join(' · ');
      return [{kind,label:markerLabels[kind]+': '+m.textContent,detail}];
    });
    const t=anyAnchor&&Number.isFinite(ts[i])&&ts[i]>=0?ts[i]:null;
    const next=i+1<ts.length?ts[i+1]:end;
    return {p,row:i,speaker,text:bodyText(p).trim(),t,end:t!=null&&Number.isFinite(next)&&next>t?next:null,
      estimated:!exact(p),chk:p.dataset.spchk||(p.hasAttribute('data-spchk')?true:''),unsure:isUnsure(p),
      verified:isVerified(p),skip:!speaker&&p.classList.contains('tagline')&&!/מדברים (?:יחד|ביחד)|דיבור חופף/.test(p.textContent),
      marks,marksKey:JSON.stringify(marks)};
  });
}
