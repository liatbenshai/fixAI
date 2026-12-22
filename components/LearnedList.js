'use client';
/* "מה המערכת למדה" מהעבודה הזו: מה יתוקן לבד מעכשיו, מה יסומן לבדיקה, ומה עוד צריך תיקון או שניים */
const GROUPS=[
  ['auto','מעכשיו יתוקן לבד','lg-auto'],
  ['flag','יסומן לך לבדיקה בפעם הבאה','lg-flag'],
  ['off','נרשם. עוד תיקון וזה יתוקן לבד','lg-off'],
];
export default function LearnedList({items,open:open0=false}){
  if(!items||!items.length)return null;
  const by=k=>items.filter(i=>(i.now==='manual'?'auto':i.now)===k);
  const autoNew=items.filter(i=>i.now==='auto'&&i.became).length;
  return (
    <details className="learned" open={open0}>
      <summary>מה המערכת למדה מהעבודה הזו ({items.length}{autoNew?`, ${autoNew} חדשים שיתוקנו לבד`:''})</summary>
      {GROUPS.map(([k,title,cls])=>{const l=by(k);if(!l.length)return null;return (
        <div key={k} className={'lg '+cls}>
          <b>{title}</b>
          <ul>{l.map((i,n)=><li key={n}><span className="w">{i.wrong}</span> ← <span className="r">{i.right}</span>
            {i.became&&k!=='off'?<span className="new">חדש</span>:null}
            {k==='off'&&i.left?<span className="ex"> ({i.valid?'מילה תקינה בעברית, ':''}עוד תיקון {i.left>1?i.left+' ':''}וייתקן לבד)</span>:null}</li>)}</ul>
        </div>);})}
    </details>
  );
}
