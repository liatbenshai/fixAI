// הסבר תמציתי מכל שכבת ראיות. ציוני דמיון אינם הסתברות או אימות.
export function evidenceForQueue(row,review){
  const details=[];
  for(const v of review.voices||[])details.push('קול: '+v.name+' · דמיון '+Number(v.score).toFixed(2)+(review.strongVoice===v.name?' · התאמה חזקה':''));
  for(const h of review.history||[])details.push('זיכרון קול (לא אימות): '+h.name+' · דמיון '+Number(h.score).toFixed(2));
  for(const e of review.external||[])details.push((e.source==='sheet'?'דף מקליט':'תוכן')+': '+(e.name||e.observed)+' · '+e.reason+' · '+e.text+(e.recorderUnsure?' · סימן ספק':''));
  for(const t of review.turns||[])details.push('רצף דיבור: '+(t.name||t.observed||'')+' · '+(t.text||'')+(t.suggestible?' · אפשרות, לא אימות':''));
  const g=review.gender;
  if(g){
    const label=x=>x==='m'?'זכר':x==='f'?'נקבה':'לא ידוע';
    details.push('מין משויך: '+label(g.assigned)+(g.matched?' · קול תואם '+g.matched+' ('+label(g.matchedGender)+')':''));
    if(g.pitch)details.push('תדר יסוד: '+g.pitch.median+'Hz · רמז ניסיוני: '+label(g.acoustic));
    if(g.mismatches.length)details.push('אי התאמה בגוף ראשון: '+g.mismatches.map(h=>h.word).join(', '));
    if(g.candidates.length)details.push('חלופות להאזנה בלבד: '+g.candidates.map(h=>h.word+' ← '+h.fix).join(', '));
    if(g.contextConflict||g.voiceConflict||g.labelConflict)details.push('ראיות מין/שיוך סותרות — לא מוצע שינוי אוטומטי');
    if(g.mixed)details.push('צורות משני המינים או תיקון עצמי אפשרי');
  }
  if(review.options?.length)details.push('חלופות: '+review.options.join(', '));
  if(review.clip?.quality?.usable===false)details.push(review.clip.quality.reason||'איכות שמע לא מספקת');
  return {row,details,conflict:review.conflict,ambiguous:review.ambiguous,preferred:review.preferred,cluster:review.cluster?.name||null,
    quality:review.clip?.quality?.usable===false,hasTurns:!!review.turns?.length,cut:review.cut?'מילה קטועה — נדרשת האזנה ובחירה מפורשת':null};
}
