import {useRef,useState} from 'react';
import {loadDict} from '../../lib/hebDict.js';
import {planRules,applyPlan} from '../../lib/applyRules.js';
import {checkSpelling} from '../../lib/spell.js';
import {ctxExample} from '../../lib/learn.js';
import {folderOf} from '../../lib/folders.js';
import {planPunct} from '../../lib/punct.js';
import {punctRulesOf,spellAsRules} from '../../lib/textRules.js';

// החלת כללים, התאמת פעלים, בדיקת כתיב (Claude) והצעות פיסוק על כל התמליל, עם ביטול משותף.
// הועבר מ-WorkScreen.js בלי שינוי התנהגות.
export function useApplyPlans({ed,flush,rules,settings,work,kind,spRef,recount,dirty,setMsg}){
  /* ---------- החלת הכללים של היום על התמליל ---------- */
  const [rulesPlan,setRulesPlan]=useState(null);
  const rulesUndo=useRef(null);const [canUndoRules,setCanUndoRules]=useState(false);
  async function openRules(){flush();await loadDict();setRulesPlan(planRules(ed.current,{rules:[...rules,...spellAsRules(settings)],settings,meeting:kind==='meeting'}));}
  // התאמת גוף בפעלים: רשימה לאישור (אחרי שלימדה תיקון גוף ב-Ctrl+5, או מכפתור בצד)
  const [verbPlan,setVerbPlan]=useState(null);
  async function openVerbs(fromTeach){
    flush();await loadDict();const plan=planRules(ed.current,{rules,settings,verbsOnly:true});
    if(fromTeach&&!plan.changes.length)return;
    setVerbPlan(plan);
  }
  function applyVerbs(ids){
    rulesUndo.current=ed.current.innerHTML;
    const n=applyPlan(verbPlan,ids);
    setVerbPlan(null);setCanUndoRules(true);recount();dirty();
    setMsg(`תוקנו ${n} פעלים. הם מסומנים בירוק בתמליל, ואפשר לבטל הכול.`);
  }
  function applyRules(ids){
    rulesUndo.current=ed.current.innerHTML;
    const n=applyPlan(rulesPlan,ids);
    setRulesPlan(null);setCanUndoRules(true);recount();dirty();
    setMsg(`הוחלו ${n} שינויים. הם מסומנים בתמליל, ואפשר לעבור עליהם ב"לבדיקה".`);
  }
  /* ---------- שגיאות כתיב ברורות (Claude) ---------- */
  const [spellPlan,setSpellPlan]=useState(null);const [spellBusy,setSpellBusy]=useState('');
  async function openSpell(){
    flush();setSpellBusy('בודק...');
    try{
      const names=spRef.current.map(s=>s.full||s.name).filter(Boolean);
      const fo=folderOf(settings,work);const mc=(work.meta&&work.meta.ctx)||{};
      const ctx=[mc.type||(fo&&fo.ctxType),fo&&fo.name?'client: '+fo.name:'',work.meta&&work.meta.meetingType?'type: '+work.meta.meetingType:'',kind==='meeting'?'a meeting':'',mc.notes,fo&&fo.note].filter(Boolean).join('. ');
      const genders=Object.fromEntries(spRef.current.filter(s=>s.gender).map(s=>[s.name,s.gender]));
      // תיקונים לפי הקשר ומילים תקינות בהקשר: Claude מקבל אותם כדוגמאות, וכך מבין מה תלוי בהקשר
      const ctxTaught=[];
      rules.forEach(r=>Object.entries(r.contexts||{}).forEach(([k,c])=>{
        if(r.right&&r.mode!=='off'&&(c.mode==='always'||((c.fixed||0)>=2&&!(c.kept||0)&&c.mode!=='off')))ctxTaught.push('only in this context, change: '+ctxExample(k,r.wrong)+' -> '+r.right);
      }));
      (settings.okCtx||[]).forEach(x=>ctxTaught.push('this is CORRECT as written, do not change: '+ctxExample(x.k,x.w)));
      const taught0=rules.filter(r=>r.right&&r.mode!=='off'&&(r.source==='manual'||r.mode==='always')).sort((a,b)=>(b.source==='manual')-(a.source==='manual')||(b.fixed||0)-(a.fixed||0)).slice(0,120).map(r=>r.wrong+' -> '+r.right);
      const taught=[...ctxTaught.slice(0,80),...taught0];
      const {plan}=await checkSpelling(ed.current,{ctx,names,genders,ok:settings.okWords||[],taught,onProgress:(a,b)=>setSpellBusy(`בודק ${a} מתוך ${b} פסקאות...`)});
      setSpellPlan(plan);
    }catch(e){setMsg('בדיקת הכתיב נכשלה: '+e.message);}
    setSpellBusy('');
  }
  /* ---------- הצעות פיסוק (ממה שנלמד מהתיקונים) ---------- */
  const [punctPlan,setPunctPlan]=useState(null);
  function openPunct(){flush();setPunctPlan(planPunct(ed.current,settings.punct&&settings.punct.stats,punctRulesOf(settings)));}
  function applyPunct(ids){
    rulesUndo.current=ed.current.innerHTML;
    const n=applyPlan(punctPlan,ids);
    setPunctPlan(null);setCanUndoRules(true);recount();dirty();
    setMsg(`הוחלו ${n} הצעות פיסוק. הן מסומנות בקו ירוק מנוקד, ואפשר לבטל הכול.`);
  }
  function applySpell(ids){
    rulesUndo.current=ed.current.innerHTML;
    const n=applyPlan(spellPlan,ids);
    setSpellPlan(null);setCanUndoRules(true);recount();dirty();
    setMsg(`הוחלו ${n} הצעות כתיב שאושרו. הן מסומנות בקו ירוק מנוקד, ואפשר לבטל הכול.`);
  }
  function undoRules(){
    if(rulesUndo.current==null)return;
    ed.current.innerHTML=rulesUndo.current;rulesUndo.current=null;setCanUndoRules(false);recount();dirty();setMsg('החלת הכללים בוטלה.');
  }
  return {rulesPlan, setRulesPlan, rulesUndo, canUndoRules, setCanUndoRules, openRules, verbPlan, setVerbPlan, openVerbs, applyVerbs, applyRules, spellPlan, setSpellPlan, spellBusy, openSpell, punctPlan, setPunctPlan, openPunct, applyPunct, applySpell, undoRules};
}
