// זיהוי דוברים עם Claude. רץ בשרת (Vercel), המפתח במשתנה הסביבה ANTHROPIC_API_KEY.
// mode 'identify': שיוך כל פסקה לדובר. mode 'sheetImage': קריאת דף מקליט בכתב יד מצילום או מ-PDF.
import Anthropic from '@anthropic-ai/sdk';
import {guideOf} from '../../../lib/convTemplates.js';

export const runtime='nodejs';
export const maxDuration=300;

const MODEL='claude-opus-5-5';

const IDENTIFY_SCHEMA={
  type:'object',additionalProperties:false,required:['assign'],
  properties:{assign:{type:'array',items:{type:'object',additionalProperties:false,required:['i','p','sure','why','mixed'],
    properties:{
      i:{type:'integer',description:'paragraph number as given'},
      p:{type:'integer',description:'person number from the list, or -1 if it cannot be told'},
      sure:{type:'boolean'},
      why:{type:'string',description:'evidence in Hebrew quoting the words that prove it (up to 15 words); empty when p is -1'},
      mixed:{type:'boolean',description:'true if two different people seem to speak inside this one paragraph'}
    }}}}
};
const SHEET_SCHEMA={
  type:'object',additionalProperties:false,required:['start','timeKind','seats','rows','agenda'],
  properties:{
    agenda:{type:'array',description:'the meeting agenda (סדר יום) items if written on the sheets, in order, without numbering; empty if none',items:{type:'string'}},
    start:{type:'string',description:'recording start clock time HH:MM if written, else empty'},
    timeKind:{type:'string',enum:['recording','clock','none'],description:'recording = time codes are positions inside the recording (mm:ss or h:mm:ss); clock = wall clock times'},
    seats:{type:'array',description:'seating map or numbered participant list, if the sheet has one',items:{type:'object',additionalProperties:false,required:['num','name','absent','sure'],
      properties:{num:{type:'string'},name:{type:'string'},absent:{type:'boolean',description:'marked as not present (for example with an X)'},sure:{type:'boolean'}}}},
    rows:{type:'array',items:{type:'object',additionalProperties:false,required:['time','num','name','words','sure'],
      properties:{time:{type:'string',description:'time code written right after this row (end of a block), else empty'},num:{type:'string',description:'speaker number as written, if numbers are used'},
        name:{type:'string'},words:{type:'string'},sure:{type:'boolean',description:'false if the first words are hard to read'}}}}}
};

const SYSTEM=`You identify who is speaking in each paragraph of a Hebrew transcript.
The transcript came from automatic transcription software that splits speakers by voice and labels them "Speaker 1", "Speaker 2" and so on. Those labels are a useful hint, but they are often wrong: two people can share one label, one person can get two labels, and short replies are often given to the wrong person.
You get the list of the people who really took part, numbered, with name, role or relation, and sometimes who speaks first, second etc.

THE MOST IMPORTANT RULE: never guess. Assign a person only when the text itself, or the information given to you, shows who it is. The evidence you may use, in this order of strength:
1. Direct address by name in the neighbouring turns: "מעיין, מה דעתך?" (the next speaker is מעיין), "תודה, רויטל" (the previous speaker is רויטל), "רויטל, בבקשה". Also a self introduction ("שמי...", "מדברת ...").
2. Direct address by role or title that matches exactly one person in the list: "אדוני היו"ר", "כבוד השופט", "אבא", "עו"ד כהן".
3. Paragraphs marked VERIFIED by the transcriber (she recognises the voice herself): absolute certainty, immutable, the strongest evidence of all, stronger than any text cue; never contradict them, and treat the people they establish as present in the neighbouring turns (a verified paragraph answered right after a question, or a name addressed next to it, tells you who the neighbours are, still only by the evidence rules below). Recorder sheet anchors (including paragraphs marked as the transcriber's manual correction: confirmed, treat as correct unless clearly impossible, and use them as strong evidence for the neighbouring paragraphs: the same software label in the same unbroken run of turns is the same person; a question addressed to someone is answered by the next speaker; turns alternate between two people. A manual pin is never evidence for a distant paragraph with the same label unless the context supports it, then sure=false; "starts mid paragraph" means the person starts speaking inside that paragraph), and the speaking order the transcriber marked.
4. The free description the transcriber wrote for a person (shown as "description"), for example "father, divorcing Shlomit" or "witness for the plaintiff". A description is NOT evidence by itself and never makes a name. It only turns words in the text into evidence when they match exactly one person: someone says about themselves something only that person can say ("אני אבא שלך", "כשהתגרשנו"), or someone is addressed by a relation or role that only one description fits ("אבא, תקשיב", "גברת, בבקשה"). A description that fits two or more people proves nothing. Use sure=true only if the words are explicit; otherwise sure=false.
5. Continuity: a paragraph that clearly continues the previous speaker (same label, no turn change) or an immediate answer to a question addressed to a specific person.
6. Dialogue structure (this is what a human transcriber does with short lines, use it): when a paragraph ends with a question or a request and the next paragraph has a DIFFERENT software label, the next paragraph is by someone else than the asker, and is usually the person asked. When a stretch is a back-and-forth between two people already established by evidence (anchors, names, verified paragraphs), the short paragraphs between them alternate: "כן", "לא", "בסדר", "אני לא יודע" or a short answer after a question belongs to the other of the two, not to a third person. Likewise a short line right after a long paragraph with a different label is the reply of the other side. Such an assignment is ALWAYS sure=false (yellow, for the transcriber to check) and "why" says what the structure was, for example: שאלה של דנה ומיד אחריה תשובה בתווית אחרת. Two more rules of the transcriber, same treatment (sure=false, say the structure in why): (a) a long paragraph, then a paragraph of two or three words, then a long one again and so on is usually a dialogue of exactly two people taking turns; use it only when the two people are established by evidence nearby. (b) When a paragraph hands over the floor ("בבקשה", "תודה, גברת X", "נעבור ל...") the next paragraph is a DIFFERENT speaker than the one who handed over. If more than one person could be the answerer and nothing narrows it, answer p=-1.
Do NOT decide who someone is from speaking style, from the topic, or from Hebrew grammatical gender ("אני חושבת"). Gender may only rule a person OUT when it clearly contradicts the list; it is never a reason to pick one. A name merely mentioned in the third person ("רויטל אמרה ש...") is not an address.
If there is no such evidence, answer p=-1 and leave why empty. It is much better to leave a paragraph unassigned than to assign it wrongly. If the software label is the only thing you have, answer p=-1.
Mark sure=true only when you have direct evidence from 1-3. If the evidence is only continuity, dialogue structure (6) or a single indirect clue, sure=false.
"why" for every assigned paragraph: a short Hebrew evidence line that quotes the words that prove it, for example: פנו אליה בשם: "מעיין, מה דעתך". If the label suggested a different person than the one you chose, say why.
Return one item for every paragraph number you are asked about.`;

const err=(msg,status=400)=>Response.json({error:msg},{status});

function peopleText(people){
  return people.map((p,i)=>`${i}. ${p.name}${p.full&&p.full!==p.name?' ('+p.full+')':''}${p.role?' - '+p.role:''}${p.desc?' | description: '+p.desc:''}${p.gender==='f'?' [אישה]':p.gender==='m'?' [גבר]':''}${p.order?' [מדבר/ת '+p.order+' בסדר]':''}${p.addr?' [פונים אליו/ה: '+p.addr+']':''}${p.label&&p.label!==p.name?' [בתמליל: '+p.label+']':''}`).join('\n');
}

export async function POST(req){
  if(!process.env.ANTHROPIC_API_KEY)return err('חסר מפתח של Claude. צריך להוסיף ב-Vercel משתנה בשם ANTHROPIC_API_KEY (ההוראות בשרשור).',501);
  let body;try{body=await req.json();}catch(e){return err('בקשה לא תקינה');}
  const client=new Anthropic();
  try{
    if(body.mode==='sheetImage'){
      const imgs=(body.images||[]).slice(0,12),pdfs=(body.pdfs||[]).slice(0,2);
      if(!imgs.length&&!pdfs.length)return err('לא התקבלה תמונה או PDF');
      const content=[...pdfs.map(d=>({type:'document',source:{type:'base64',media_type:'application/pdf',data:d}})),
        ...imgs.map(im=>({type:'image',source:{type:'base64',media_type:im.media||'image/jpeg',data:im.data}})),
        {type:'text',text:`These are handwritten recorder sheets (דפי מקליט) from a recorded Hebrew meeting. The recorder wrote, in order, who spoke and the first words they said, with a time code every 10-15 minutes or so.
Often the speakers are written as numbers, and another page has a seating map or a list that gives each number a name (an X next to a name usually means that person is absent). Read that map into seats.
Then read the turns into rows in the order they happened. The form is in Hebrew: read the columns right to left, and each column top to bottom, block after block. In each row: num = the speaker number as written (or empty), name = the person's name (resolved through the seating map when numbers are used), words = the first words as written, sure=false when the words are hard to read (still give your best reading). An arrow next to a number usually means a quick back and forth between two people; just keep the rows as written.
time: a time code written under or next to a block belongs to the last row of that block; leave time empty in other rows. timeKind: "recording" if the time codes are positions in the recording (טיים קוד), "clock" if they are wall clock times.
When a name clearly matches one of these known participants, use the participant's name exactly as listed:
${peopleText(body.people||[])}
start: the recording start clock time if it is written.
agenda: if the sheets list the meeting agenda (סדר יום), copy each item as a short line in order, without its number; otherwise an empty list.`}];
      const r=await client.messages.stream({model:MODEL,max_tokens:32000,output_config:{effort:'high',format:{type:'json_schema',schema:SHEET_SCHEMA}},
        messages:[{role:'user',content}]}).finalMessage();
      return Response.json(parseOut(r));
    }
    // identify
    const people=body.people||[],lines=body.lines||[];
    if(!people.length)return err('צריך למלא לפחות שני דוברים בשלב 2');
    if(!lines.length)return err('אין פסקאות לזיהוי');
    const parts=[];
    const guide=guideOf(body.ctx&&body.ctx.template);
    if(guide)parts.push('About this kind of conversation (structure only, never a reason to assign without evidence):\n'+guide);
    if(body.ctx&&(body.ctx.type||body.ctx.notes))parts.push(`Conversation type: ${body.ctx.type||'-'}\nNotes from the transcriber: ${body.ctx.notes||'-'}`);
    if(body.folder)parts.push(`Client / folder: ${body.folder}`);
    parts.push('People (number. name - role):\n'+peopleText(people));
    if(body.habits&&body.habits.length)parts.push('Speaking habits learned from earlier recordings of this client (a weak hint only: never enough on its own to assign a person):\n'+body.habits.map(h=>`${h.name}: ${h.phrases.join(' | ')}`).join('\n'));
    if(body.fixes&&body.fixes.length)parts.push('Mistakes of earlier identification passes that the transcriber corrected (learn the pattern, such as which phrasing or topic belonged to whom; never copy a name without evidence in the paragraph itself):\n'+body.fixes.slice(0,25).join('\n'));
    if(body.labelStats)parts.push('So far in this recording, software labels went to (counting only paragraphs proven by direct evidence; a label often mixes several people, so this never justifies assigning a paragraph by its label alone): '+body.labelStats);
    if(body.before&&body.before.length)parts.push('Paragraphs just before this part (already decided, for context only):\n'+body.before.map(l=>`[${l.who}] ${l.text}`).join('\n'));
    if(body.anchors&&body.anchors.length)parts.push('Recorder sheet anchors:\n'+body.anchors.map(a=>`paragraph ${a.i}: ${a.name}${a.mid?' (starts mid paragraph)':''}${a.ver?' [VERIFIED BY THE TRANSCRIBER, FINAL]':''} - wrote "${a.words}"`).join('\n'));
    if(body.stretches&&body.stretches.length)parts.push('Recorder sheet order between anchors. The recorder sheet is mostly a numbered list of who spoke, in order. Between paragraph FROM (whose speaker is known, named as start) and paragraph TO (known, named as end) the sheet lists these turns in this order; they could not be matched to paragraphs by their words. How the transcriber reads it: (1) numbers written one per line with no words, for example 1, 5, 3, are people talking with each other in a row until another speaker enters and breaks the run; inside such a run paragraphs belong only to them. (2) Once a voice is known, a change of speaker (a different software label, an answer, a new topic) is usually the NEXT person in this order after the one who spoke, so follow the list forward turn by turn. (3) A very short paragraph (one or two words) that falls at a turn change may be given to the next person in the order, but then sure=false and why says: לפי סדר הדף, לבדוק בקול. When more than one person could fit and nothing in the text narrows it, answer p=-1. Never contradict direct evidence in the text (address by name, self introduction) and never contradict a known anchor or a verified paragraph:\n'+body.stretches.map(s=>`from ${s.from}${s.start?' ('+s.start+')':''} to ${s.to}${s.end?' ('+s.end+')':''}: `+s.turns.map(t=>`${t.name}${t.words?' (\"'+t.words+'\")':''}`).join(' -> ')).join('\n'));
    parts.push('Paragraphs to decide (number | software label | time | text):\n'+lines.map(l=>`${l.i} | ${l.sp} | ${l.t||''} | ${l.text}`).join('\n'));
    const stream=client.messages.stream({model:MODEL,max_tokens:32000,system:SYSTEM,
      output_config:{effort:'medium',format:{type:'json_schema',schema:IDENTIFY_SCHEMA}},
      messages:[{role:'user',content:parts.join('\n\n')}]});
    const r=await stream.finalMessage();
    const out=parseOut(r);
    return Response.json({...out,usage:r.usage?{in:r.usage.input_tokens,out:r.usage.output_tokens}:null});
  }catch(e){
    if(e instanceof Anthropic.AuthenticationError)return err('המפתח של Claude לא תקין. כדאי לבדוק אותו ב-Vercel.',502);
    if(e instanceof Anthropic.RateLimitError)return err('Claude עמוס כרגע. כדאי לנסות שוב בעוד דקה.',503);
    if(e instanceof Anthropic.APIConnectionError)return err('אין חיבור ל-Claude כרגע. כדאי לנסות שוב בעוד רגע.',503);
    if(e instanceof Anthropic.APIError)return err('שגיאה מ-Claude ('+e.status+'): '+e.message,502);
    return err('שגיאה: '+e.message,500);
  }
}
function parseOut(r){
  if(r.stop_reason==='refusal')throw new Error('Claude סירב לבקשה');
  if(r.stop_reason==='max_tokens')throw new Error('התשובה נקטעה. כדאי לנסות שוב.');
  const t=(r.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
  return JSON.parse(t);
}
