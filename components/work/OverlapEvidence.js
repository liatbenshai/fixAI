'use client';
export default function OverlapEvidence({overlap}){
  if(!overlap)return null;
  const near=overlap.startsWith('near-'),unclear=overlap.endsWith('unclear');
  return <div style={{margin:'6px 0'}}>
    <b>{near?'צמוד לסימון חפיפה — גבולות לא ידועים':'סימון דיבור חופף בפסקה'}</b>
    <p className="hint">{unclear?'קיים סימון של קושי בפענוח.':'הסימון אינו קובע שהדברים אינם מובנים.'}
    {' '}יש להאזין למקור ולכל קול בנפרד, להפריד בין הדוברים ולשמר כל מילה שניתן לפענח. אין להסיק מילים או לשייך את כל המקטע לדובר יחיד.</p>
    <p className="hint">לא שימש כדגימת קול, לזיכרון או להצעת שינוי שם. אפשר להשתמש בכלי "הפרדת קולות חופפים" בנגן.</p>
  </div>;
}
