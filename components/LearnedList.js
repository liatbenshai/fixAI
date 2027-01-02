'use client';
/* "מה המערכת למדה" מהעבודה הזו: כל כלל עם הסבר קצר מה הוא עושה ומתי יופעל */
const GROUPS=[
  ['auto','יתוקן לבד מעכשיו','lg-auto','בתמליל הבא זה יתוקן בלי שתצטרכי לעשות כלום.'],
  ['flag','יסומן לך לבדיקה','lg-flag','בתמליל הבא זה יסומן, ואת מחליטה אם לתקן.'],
  ['ctx','תלוי הקשר','lg-flag','התיקון ייבחן רק בהקשרים שנלמדו או אושרו.'],
  ['off','נרשם, עוד לא פועל','lg-off','המערכת זוכרת את התיקון, אך עדיין אין ראיות מספיקות או אישור מפורש.'],
];
function Line({i,k}){
  if(i.punct)return (<li><span className="tag">פיסוק</span> <span className="r">{i.rule||(i.wrong+' ← '+i.right)}</span>
    {i.became&&k!=='off'?<span className="new">חדש</span>:null}
    {k==='off'&&i.left?<span className="ex"> (נראה {i.fixed} {i.fixed===1?'פעם':'פעמים'}, עוד תיקון {i.left>1?i.left+' ':''}וזה יופעל)</span>:null}</li>);
  return (<li><span className="tag">מילה</span> <span className="w">{i.wrong}</span> ← <span className="r">{i.right}</span>
    {i.became&&k!=='off'?<span className="new">חדש</span>:null}
    {k==='off'&&i.left?<span className="ex"> ({i.valid?'זו מילה תקינה בעברית, לכן ממתינים. ':''}נדרשות ראיות נוספות)</span>:null}</li>);
}
export default function LearnedList({items,open:open0=false}){
  if(!items||!items.length)return null;
  const by=k=>items.filter(i=>(i.now==='manual'?'auto':i.now)===k);
  const autoNew=items.filter(i=>i.now==='auto'&&i.became).length;
  const nPunct=items.filter(i=>i.punct).length;
  return (
    <details className="learned" open={open0}>
      <summary>מה המערכת למדה מהעבודה הזו ({items.length-nPunct} מילים{nPunct?`, ${nPunct} כללי פיסוק`:''}{autoNew?`, ${autoNew} חדשים שיתוקנו לבד`:''})</summary>
      <p className="ex" style={{margin:'4px 0'}}>זה רק מה שנלמד מהתיקונים בעבודה הזו. כל מה שנצבר עד היום, כולל כללים שכתבת בעצמך, נמצא בעמוד "זיכרון".</p>
      {GROUPS.map(([k,title,cls,expl])=>{const l=by(k);if(!l.length)return null;return (
        <div key={k} className={'lg '+cls}>
          <b>{title}</b> <span className="ex">{expl}</span>
          <ul>{l.map((i,n)=><Line key={n} i={i} k={k}/>)}</ul>
        </div>);})}
    </details>
  );
}
