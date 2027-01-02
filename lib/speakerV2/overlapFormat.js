import {overlapTags,overlapMark} from './overlapMarks.js';

export const PLAIN_OVERLAP_NOTE='(מדברים יחד)';
export const LEGACY_UNCLEAR_NOTE='(מדברים יחד- לא ניתן לפענח חד משמעית מה שנאמר)';

// חפיפה בלבד לעולם אינה מורחבת להערת אי-פענוח. הערה מפורשת של קושי בפענוח
// נשמרת (או מנוסחת לפי הגדרה קודמת שעדיין כוללת את הקושי).
export function splitOverlapLines(lines,unclearNote){
  const out=[];let count=0;
  for(const line of lines){
    const tags=overlapTags(line.content);
    if(!tags.length){out.push({...line});continue;}
    let pos=0,hasSpeech=false;
    const speech=end=>{
      let content=line.content.slice(pos,end).trim();
      if(pos>0)content=content.replace(/^[,.]\s*/,'');
      if(!content)return;
      const {t,...rest}=line;
      out.push({...rest,content,...(!hasSpeech&&t!=null?{t}:{})});
      hasSpeech=true;
    };
    for(const tag of tags){
      speech(tag.start);
      const rawNote=tag.kind==='marked'?PLAIN_OVERLAP_NOTE:
        overlapMark(unclearNote,true)==='unclear'?unclearNote:tag.text;
      const content=rawNote.trim().replace(/^\[([\s\S]*)\]$/,'($1)');
      // חותמת השורה חלה על תחילתה, לא על נקודת חילופי דוברים שלא נמדדה.
      // כשהערה רק לפני הדיבור, חותמת הדיבור העוקב נשמרת גם היא.
      out.push({speaker:null,content,note:true,...(!hasSpeech&&tag.start===0&&line.t!=null?{t:line.t}:{})});
      count++;pos=tag.end;
    }
    speech(line.content.length);
  }
  return {lines:out,count};
}

export function isOverlapNoteText(text,params){
  const t=String(text||'').trim();
  return !!t&&(!!overlapMark(t,true)||t===String(params?.crossText||LEGACY_UNCLEAR_NOTE).trim());
}
export function withoutOverlapNotes(paras,params){
  return paras.filter(p=>p.speaker||!isOverlapNoteText(p.text,params)).map(p=>p.text).join(' ');
}

// פסיק מפורש לפני ההערה נשמר גם אחרי כללי פיסוק ולמידה.
// אין להמיר נקודה או להמציא פסיק אם לא ידוע שהמשפט נקטע.
const tailMarks=/[\u2066-\u2069\ue002]+$/;
const bareEnd=s=>String(s||'').trimEnd().replace(tailMarks,'').trimEnd();
export function explicitOverlapCommas(lines,params){
  return lines.filter((l,i)=>l.speaker&&bareEnd(l.content).endsWith(',')&&
    lines[i+1]?.note&&isOverlapNoteText(lines[i+1].content,params));
}
export function restoreOverlapCommas(lines){
  let count=0;
  for(const l of lines){
    const text=l.content.trimEnd(),end=bareEnd(text);
    if(!end||end.endsWith(','))continue;
    const trailing=text.slice(end.length);
    l.content=end.replace(/[.,:;?!…]+$/,'')+','+trailing;
    count++;
  }
  return count;
}
