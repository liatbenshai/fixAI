// זיהוי דוברים עם Claude. רץ בשרת (Vercel), המפתח במשתנה הסביבה ANTHROPIC_API_KEY.
// mode 'identify': שיוך כל פסקה לדובר. mode 'sheetImage': קריאת דף מקליט בכתב יד מצילום או מ-PDF.
import Anthropic from '@anthropic-ai/sdk';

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
      why:{type:'string',description:'short reason in Hebrew (up to 12 words); empty when obvious'},
      mixed:{type:'boolean',description:'true if two different people seem to speak inside this one paragraph'}
    }}}}
};
const SHEET_SCHEMA={
  type:'object',additionalProperties:false,required:['start','timeKind','seats','rows'],
  properties:{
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
You get the list of the people who really took part, numbered, with name, role or relation, gender, and sometimes who speaks first, second etc. Use every clue in the text:
- who is addressed by name, title or role in the previous or next paragraph ("תודה אדוני היו"ר", "כבוד השופט", "אבא", "עו"ד כהן, בבקשה"), and self introductions;
- what fits each role (a chair opens, gives the floor, calls votes and moves to the next item; a prosecutor or lawyer asks and a witness answers; a mediator steers; a parent and a child talk differently);
- Hebrew grammatical gender of verbs and adjectives about the speaker ("אני חושבת") and about the person addressed;
- turn taking: a question is usually answered by someone else, the person given the floor speaks next;
- the conversation type and the free notes;
- anchors from the recorder's sheet: the recorder wrote the first words of who spoke, in order. Treat an anchor as correct unless it is clearly impossible; "starts mid paragraph" means the person starts speaking inside that paragraph;
- speaking habits learned from earlier recordings of the same client.
Return one item for every paragraph number you are asked about. Use p=-1 only if there is really no way to tell. Mark sure=false when you are guessing. Write "why" in Hebrew, short, mainly when you changed the person from what the software label suggests or when you are unsure.`;

const err=(msg,status=400)=>Response.json({error:msg},{status});

function peopleText(people){
  return people.map((p,i)=>`${i}. ${p.name}${p.full&&p.full!==p.name?' ('+p.full+')':''}${p.role?' - '+p.role:''}${p.gender==='f'?' [אישה]':p.gender==='m'?' [גבר]':''}${p.order?' [מדבר/ת '+p.order+' בסדר]':''}${p.addr?' [פונים אליו/ה: '+p.addr+']':''}${p.label&&p.label!==p.name?' [בתמליל: '+p.label+']':''}`).join('\n');
}

export async function POST(req){
  if(!process.env.ANTHROPIC_API_KEY)return err('חסר מפתח של Claude. צריך להוסיף ב-Vercel משתנה בשם ANTHROPIC_API_KEY (ההוראות בשרשור).',501);
  let body;try{body=await req.json();}catch(e){return err('בקשה לא תקינה');}
  const client=new Anthropic();
  try{
    if(body.mode==='sheetImage'){
      const imgs=(body.images||[]).slice(0,8),pdfs=(body.pdfs||[]).slice(0,2);
      if(!imgs.length&&!pdfs.length)return err('לא התקבלה תמונה או PDF');
      const content=[...pdfs.map(d=>({type:'document',source:{type:'base64',media_type:'application/pdf',data:d}})),
        ...imgs.map(im=>({type:'image',source:{type:'base64',media_type:im.media||'image/jpeg',data:im.data}})),
        {type:'text',text:`These are handwritten recorder sheets (דפי מקליט) from a recorded Hebrew meeting. The recorder wrote, in order, who spoke and the first words they said, with a time code every 10-15 minutes or so.
Often the speakers are written as numbers, and another page has a seating map or a list that gives each number a name (an X next to a name usually means that person is absent). Read that map into seats.
Then read the turns into rows in the order they happened. The form is in Hebrew: read the columns right to left, and each column top to bottom, block after block. In each row: num = the speaker number as written (or empty), name = the person's name (resolved through the seating map when numbers are used), words = the first words as written, sure=false when the words are hard to read (still give your best reading). An arrow next to a number usually means a quick back and forth between two people; just keep the rows as written.
time: a time code written under or next to a block belongs to the last row of that block; leave time empty in other rows. timeKind: "recording" if the time codes are positions in the recording (טיים קוד), "clock" if they are wall clock times.
When a name clearly matches one of these known participants, use the participant's name exactly as listed:
${peopleText(body.people||[])}
start: the recording start clock time if it is written.`}];
      const r=await client.messages.stream({model:MODEL,max_tokens:32000,output_config:{effort:'high',format:{type:'json_schema',schema:SHEET_SCHEMA}},
        messages:[{role:'user',content}]}).finalMessage();
      return Response.json(parseOut(r));
    }
    // identify
    const people=body.people||[],lines=body.lines||[];
    if(!people.length)return err('צריך למלא לפחות שני דוברים בשלב 2');
    if(!lines.length)return err('אין פסקאות לזיהוי');
    const parts=[];
    if(body.ctx&&(body.ctx.type||body.ctx.notes))parts.push(`Conversation type: ${body.ctx.type||'-'}\nNotes from the transcriber: ${body.ctx.notes||'-'}`);
    if(body.folder)parts.push(`Client / folder: ${body.folder}`);
    parts.push('People (number. name - role):\n'+peopleText(people));
    if(body.habits&&body.habits.length)parts.push('Speaking habits learned from earlier recordings of this client:\n'+body.habits.map(h=>`${h.name}: ${h.phrases.join(' | ')}`).join('\n'));
    if(body.labelStats)parts.push('So far in this recording, software labels went to: '+body.labelStats);
    if(body.before&&body.before.length)parts.push('Paragraphs just before this part (already decided, for context only):\n'+body.before.map(l=>`[${l.who}] ${l.text}`).join('\n'));
    if(body.anchors&&body.anchors.length)parts.push('Recorder sheet anchors:\n'+body.anchors.map(a=>`paragraph ${a.i}: ${a.name}${a.mid?' (starts mid paragraph)':''} - wrote "${a.words}"`).join('\n'));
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
