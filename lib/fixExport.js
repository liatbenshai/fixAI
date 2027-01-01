// ייצוא תיקוני הטקסט של המערכת לבדיקה, ואבחון חינמי (בלי Claude) של טעויות חוזרות.
// משווה שלושה נוסחים של אותה עבודה: הגולמי מה-AI, מה שהכללים הפיקו (baseline), והנוסח הסופי שלך.
// לכל שינוי של המערכת: נשאר / בוטל / שונה על ידך. ושינויים שהוספת בעצמך.
import {diffTokens} from './diffTokens.js';
import {stripAll,parseLines,TS_RE} from './engine.js';
import {norm,hasTaughtContext} from './learn.js';
import {normRule} from './prefix.js';

export const tokP=text=>stripAll(String(text||'')).split(/\s+/).filter(Boolean);
export const rawContent=raw=>parseLines(String(raw||'').replace(TS_RE,' ')).filter(l=>!l.note).map(l=>l.content).join(' ');

// רצפי שינוי [{a0,a1,b0,b1}] בין שני מערכי מילים. ההשוואה על המילה בלי פיסוק, כדי ששינוי פסיק לא יסיט את ההתאמה,
// ואז כל מילה שנשארה ושונתה רק בפיסוק נספרת כשינוי של מילה אחת
export function hunks(A,B){
  const key=w=>norm(w)||w;
  const out=[];let ia=0,ib=0,cur=null;
  const close=()=>{if(cur){out.push(cur);cur=null;}};
  diffTokens(A.map(key),B.map(key)).forEach(p=>{
    if(!p.added&&!p.removed){
      close();
      for(let k=0;k<p.count;k++)if(A[ia+k]!==B[ib+k])out.push({a0:ia+k,a1:ia+k+1,b0:ib+k,b1:ib+k+1});
      ia+=p.count;ib+=p.count;return;
    }
    if(!cur)cur={a0:ia,a1:ia,b0:ib,b1:ib};
    if(p.removed){ia+=p.count;cur.a1=ia;}else{ib+=p.count;cur.b1=ib;}
  });
  close();
  return out;
}

const FILLERS=new Set(['אה','אהה','אמ','אממ','אהמ','הממ','אההה']);
export const REASONS={
  filler:{label:'מחיקת "אה" ומילות מילוי',fix:'אם נמחקות מילים שצריך להשאיר: לצמצם את הרשימה או לכבות את המחיקה בסוג העבודה הזה.'},
  punct:{label:'פיסוק (פסיק, נקודה, מקף)',fix:'לבדוק את כלל הפיסוק האוטומטי או את כלל החזרה ("כן, כן"), ולהוסיף חריגים.'},
  number:{label:'מספרים, תאריכים ושעות',fix:'לבדוק את הצורה (ספרות מול מילים, נקודה מול מילה) בהגדרות המספרים, ולהוסיף חריגים.'},
  manual:{label:'כלל ידני (מילון קבוע)',fix:'כלל שכתבת בעצמך מתקן במקום שלא צריך: להוסיף לו הקשר (לפני/אחרי) או להסיר אותו.'},
  learnedAuto:{label:'כלל שנלמד (תיקון אוטומטי)',fix:'כלל שנלמד פועל בהקשר שגוי: לסמן "המילה תקינה בהקשר", או להגביל להקשר.'},
  learnedFlag:{label:'כלל שנלמד (סימון בלבד)',fix:'זה רק סימון לבדיקה, אבל שונה: בודקים אם הסימון מחליף את המילה בפועל.'},
  delete:{label:'מחיקת מילים (שלא מילות מילוי)',fix:'לבדוק אילו מילים נמחקו: כלל חזרות, מיזוג או ניקוי טקסט.'},
  engine:{label:'מנוע הכללים הכלליים (לא כלל שמור)',fix:'זה תיקון של המנוע עצמו (לא נלמד): להוסיף חריג בקוד או בהגדרות לפי הדוגמאות.'},
  user:{label:'שינוי שלך (המערכת לא נגעה)',fix:'אלה תיקונים ידניים. חוזרים בכמה עבודות: מועמדים לכלל חדש.'},
};

function reasonOf(from,to,rules){
  const f=from.map(norm).filter(Boolean).join(' '),t=to.map(norm).filter(Boolean).join(' ');
  if(f&&f===t)return {id:'punct'};
  if(!to.length&&from.length&&from.every(w=>FILLERS.has(norm(w))))return {id:'filler'};
  if(/\d/.test(to.join(' '))&&!/\d/.test(from.join(' ')))return {id:'number'};
  if(/\d/.test(from.join(' '))&&/\d/.test(to.join(' ')))return {id:'number'};
  if(f&&t){
    const n=normRule(f,t);
    const r=rules.find(x=>(x.wrong===f&&x.right===t)||(x.wrong===n.wrong&&x.right===n.right));
    if(r){
      const st=(r.fixed||0)+'/'+(r.kept||0);
      if(r.source==='manual')return {id:'manual',rule:f+' ← '+t,stat:st,ruleId:r.id};
      const auto=r.mode==='always'||r.mode==='auto'||(r.mode!=='off'&&r.mode!=='flag'&&(r.fixed||0)>=2);
      return {id:auto?'learnedAuto':'learnedFlag',rule:r.wrong+' ← '+r.right,stat:'תוקן '+(r.fixed||0)+', נשאר '+(r.kept||0),ruleId:r.id};
    }
  }
  if(!to.length)return {id:'delete'};
  return {id:'engine'};
}

const ctxOf=(B,b0,b1,n)=>({before:B.slice(Math.max(0,b0-n),b0).join(' '),after:B.slice(b1,b1+n).join(' ')});

// raw: הטקסט הגולמי, baseline: פלט הכללים (תוכן בלבד), final: הנוסח הסופי (תוכן בלבד). rules: הכללים השמורים
export function buildChanges({raw,baseline,final,rules=[],ctx=5}){
  const R=tokP(rawContent(raw)),B=tokP(baseline),F=tokP(final);
  const sys=hunks(R,B),usr=hunks(B,F);
  const used=new Set();
  const rows=[];
  sys.forEach(h=>{
    const from=R.slice(h.a0,h.a1),to=B.slice(h.b0,h.b1);
    const ov=[];
    usr.forEach((u,k)=>{
      const hit=h.b0===h.b1?(u.a0===h.b0&&u.a1===u.a0):(u.a0<h.b1&&u.a1>h.b0);
      if(hit){ov.push(u);used.add(k);}
    });
    let status='kept',fin=to;
    if(ov.length){
      const first=ov[0],last=ov[ov.length-1];
      fin=[...B.slice(h.b0,Math.max(h.b0,Math.min(first.a0,h.b1))),...F.slice(first.b0,last.b1),...B.slice(Math.min(h.b1,Math.max(last.a1,h.b0)),h.b1)];
      status=fin.join(' ')===from.join(' ')?'reverted':'modified';
    }
    rows.push({status,from:from.join(' '),to:to.join(' '),final:fin.join(' '),reason:reasonOf(from,to,rules),...ctxOf(B,h.b0,h.b1,ctx)});
  });
  usr.forEach((u,k)=>{
    if(used.has(k))return;
    rows.push({status:'added',from:B.slice(u.a0,u.a1).join(' '),to:'',final:F.slice(u.b0,u.b1).join(' '),reason:{id:'user'},...ctxOf(B,u.a0,u.a1,ctx)});
  });
  return rows;
}

export const STATUS={kept:'נשאר',reverted:'בוטל (חזר למקור)',modified:'שונה לנוסח אחר',added:'שינוי שלך'};

const cell=(s,max)=>{s=String(s||'');if(max&&s.length>max)s=s.slice(0,max)+'…';return '"'+s.replace(/"/g,'""')+'"';};
// opts: {onlyDiff: רק מה שלא נשאר, ctx: מילות הקשר, maxChars: קיצור תאים, maxRows}
export function toCsv(rows,opts={}){
  const {onlyDiff=false,ctx=5,maxChars=0,maxRows=0}=opts;
  let list=onlyDiff?rows.filter(r=>r.status!=='kept'):rows;
  if(maxRows)list=list.slice(0,maxRows);
  const cut=(s,left)=>{const w=String(s||'').split(' ').filter(Boolean);return (left?w.slice(-ctx):w.slice(0,ctx)).join(' ');};
  const head=['#','מצב','מקור (AI)','המערכת שינתה ל','סיבה','כלל','הנוסח הסופי','לפני','אחרי'];
  const lines=[head.map(h=>cell(h)).join(',')];
  list.forEach((r,i)=>lines.push([i+1,STATUS[r.status],r.from,r.to,REASONS[r.reason.id].label,r.reason.rule?r.reason.rule+' ('+r.reason.stat+')':'',r.final,ctx?cut(r.before,true):'',ctx?cut(r.after,false):''].map(x=>cell(x,maxChars)).join(',')));
  return '﻿'+lines.join('\r\n');
}

// אבחון: לכל סיבה, כמה מהשינויים נשארו ומה בוטל, הזוגות שבוטלו הכי הרבה, ופתרון מוצע
export function diagnoseFixes(rows){
  const by={};
  rows.forEach(r=>{
    const c=by[r.reason.id]||(by[r.reason.id]={n:0,kept:0,reverted:0,modified:0,added:0,pairs:{}});
    c.n++;c[r.status]++;
    if(r.status==='reverted'||r.status==='modified'){
      const k=r.from+' ← '+r.to;const p=c.pairs[k]||(c.pairs[k]={from:r.from,to:r.to,final:r.final,n:0,rule:r.reason.rule||'',before:r.before,after:r.after});p.n++;
    }
  });
  const total=rows.filter(r=>r.status!=='added').length;
  const causes=Object.entries(by).map(([id,c])=>{
    const sysN=c.kept+c.reverted+c.modified;
    const wrong=c.reverted+c.modified;
    return {id,...REASONS[id],n:c.n,kept:c.kept,reverted:c.reverted,modified:c.modified,added:c.added,
      wrongPct:sysN?Math.round(100*wrong/sysN):0,
      top:Object.values(c.pairs).sort((a,b)=>b.n-a.n).slice(0,5)};
  }).filter(c=>c.id==='user'?c.n:c.reverted+c.modified>0).sort((a,b)=>(b.reverted+b.modified+b.added)-(a.reverted+a.modified+a.added));
  return {total,kept:rows.filter(r=>r.status==='kept').length,reverted:rows.filter(r=>r.status==='reverted').length,modified:rows.filter(r=>r.status==='modified').length,added:rows.filter(r=>r.status==='added').length,causes};
}

export function diagnosisText(d,title=''){
  const L=['אבחון תיקוני טקסט'+(title?' – '+title:''),
    `שינויי מערכת: ${d.total}. נשארו: ${d.kept}. בוטלו: ${d.reverted}. שונו: ${d.modified}. שינויים שהוספת: ${d.added}.`,''];
  d.causes.forEach(c=>{
    L.push(`● ${c.label}: בוטלו ${c.reverted}, שונו ${c.modified}, נשארו ${c.kept}${c.id==='user'?`, שינויים שלך ${c.added}`:` (${c.wrongPct}% לא התקבלו)`}`);
    c.top.forEach(p=>L.push(`   ${p.n}× "${p.from}" ← "${p.to}"${p.final!==p.to?` (אצלך: "${p.final}")`:''}${p.rule?' [כלל: '+p.rule+']':''}`));
    L.push('   פתרון מוצע: '+c.fix,'');
  });
  return L.join('\n');
}

// כללים שנלמדו (לא ידניים, ולא כאלה שהוגדרו "תמיד") שפעלו בעבודות ובוטלו או שונו. לכל כלל: כמה פעמים בוטל/שונה מול כמה נשאר
export function weakRules(rows,rules){
  const byId=new Map(rules.map(r=>[r.id,r]));
  const m=new Map();
  rows.forEach(r=>{
    const id=r.reason&&r.reason.ruleId;if(id==null)return;
    const rule=byId.get(id);if(!rule||rule.source==='manual'||rule.mode==='always'||rule.mode==='off'||rule.source==='context'||hasTaughtContext(rule))return;
    const c=m.get(id)||{id,rule:r.reason.rule,kept:0,wrong:0};
    if(r.status==='kept')c.kept++;else if(r.status==='reverted'||r.status==='modified')c.wrong++;
    m.set(id,c);
  });
  return [...m.values()].filter(c=>c.wrong>0).sort((a,b)=>(b.wrong-b.kept)-(a.wrong-a.kept)||b.wrong-a.wrong);
}
