// תיקון אחד מציע שורות דומות: אחרי שהעברת פסקאות מדובר O לדובר N, הפסקאות הסמוכות של אותו O
// ברצף רצוף (עד שמופיע דובר אחר, או פסקה שאישרת/תיקנת ידנית) הן כנראה אותה טעות. אף אחת לא משתנה בלי אישור.
// lines: [{speaker, man, ver}] לפי סדר התמליל. fixed: [{k, was}] אינדקסים שתוקנו והדובר שהיה להם
export function similarCandidates(lines,fixed){
  const fixedAt=new Map(fixed.map(f=>[f.k,f.was]));
  const out=new Set();
  fixed.forEach(({k,was})=>{
    for(const dir of [-1,1]){
      for(let q=k+dir;q>=0&&q<lines.length;q+=dir){
        const l=lines[q];
        if(fixedAt.has(q)){continue;}
        if(l.speaker!==was||l.man||l.ver)break;
        out.add(q);
      }
    }
  });
  return [...out].sort((a,b)=>a-b);
}
