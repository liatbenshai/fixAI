// תיקון שגיאות כתיב ברורות בתמליל עם Claude. רץ בשרת (Vercel), המפתח במשתנה הסביבה ANTHROPIC_API_KEY.
// מקבל פסקאות ממוספרות, ומחזיר רק תיקונים של מילה בודדת (או צירוף קצר) שבהם ברור שזו שגיאת תמלול/כתיב.
import Anthropic from '@anthropic-ai/sdk';

export const runtime='nodejs';
export const maxDuration=300;

const MODEL='claude-opus-5-5';
const SCHEMA={
  type:'object',additionalProperties:false,required:['fixes'],
  properties:{fixes:{type:'array',items:{type:'object',additionalProperties:false,required:['i','wrong','right','why'],
    properties:{
      i:{type:'integer',description:'paragraph number as given'},
      wrong:{type:'string',description:'the exact text as it appears in the paragraph (one word or a short phrase, max 3 words)'},
      right:{type:'string',description:'the corrected text'},
      why:{type:'string',description:'very short reason in Hebrew (up to 8 words)'}
    }}}}
};
const SYSTEM=`You are a Hebrew-fluent proofreader and you read the recording's CONTEXT first (court, family conversation, municipal meeting, and so on): choose the word that fits the setting, for example in a court hearing "תביעה" and never "תבעה", and in a conversation between a couple about relatives "דודה" and "סבתא" and not a similar-sounding word.
You proofread Hebrew transcripts of recorded speech (often municipal council and board meetings) that were produced by speech-to-text software and then partly corrected by a professional transcriber.
Find only CLEAR errors: misspelled words, words the speech-to-text software got wrong where the intended word is obvious from context (for example "מועץ עיר" -> "מועצת עיר", "פרוטוקל" -> "פרוטוקול"), wrong grammatical gender or number agreement that is clearly a recognition error, and split or joined words ("ראשהעיר" -> "ראש העיר").
Also fix CLEAR gender-agreement errors of the speaker about themselves, using the speaker's known gender (given below): a male speaker saying "אני יכולה" or "אני הלכתי" in the feminine form, or a female speaker in the masculine, is a recognition error and is fixed to the matching form. Only first-person self-reference and words clearly about that speaker; never change who is addressed.
Do NOT change: the speaker's wording or style, spoken/colloquial forms, word order, repetitions, filler words, punctuation, numbers, dates, times, names of people or places unless clearly misspelled, English words, anything in brackets or parentheses, and anything you are not sure about. A transcript must keep what was said, so when a word is valid Hebrew and could have been said, leave it.
Return each fix with the paragraph number, the exact wrong text as it appears (so it can be found), and the replacement. Return an empty list if there is nothing clear to fix.`;

const err=(m,s)=>Response.json({error:m},{status:s});
export async function POST(req){
  if(!process.env.ANTHROPIC_API_KEY)return err('חסר מפתח של Claude (ANTHROPIC_API_KEY) בהגדרות של Vercel.',500);
  let body;try{body=await req.json();}catch(e){return err('בקשה לא תקינה',400);}
  const lines=(body.lines||[]).map(l=>({...l,sp:typeof l.sp==='string'?l.sp:''})).filter(l=>Number.isInteger(l.i)&&typeof l.text==='string').slice(0,400);
  if(!lines.length)return Response.json({fixes:[]});
  const client=new Anthropic();
  try{
    const parts=[];
    if(body.ctx)parts.push('About this recording: '+String(body.ctx).slice(0,1500));
    if(body.names&&body.names.length)parts.push('Participants (correct spelling of names): '+body.names.slice(0,60).join('; '));
    if(body.taught&&body.taught.length)parts.push('Corrections this transcriber has taught (wrong -> right). Apply the same corrections and follow the same style. Lines that say "only in this context" or "CORRECT as written" are context-dependent: the word in square brackets is the one in question, and the same word may be right or wrong depending on the surrounding words, so decide by the meaning of the sentence and use these as examples, never as a blanket rule:\n'+body.taught.slice(0,150).map(String).join('\n'));
    if(body.ok&&body.ok.length)parts.push('Words the transcriber marked as correct. Never change these: '+body.ok.slice(0,300).map(String).join(', '));
    if(body.genders&&Object.keys(body.genders).length)parts.push('Known gender of speakers (m = male, f = female):\n'+Object.entries(body.genders).slice(0,60).map(([n,g])=>`${n}: ${g==='f'?'f':g==='m'?'m':'unknown'}`).join('\n'));
    parts.push('Paragraphs (number | speaker | text):\n'+lines.map(l=>`${l.i} | ${String(l.sp||'').slice(0,60)} | ${l.text.slice(0,4000)}`).join('\n'));
    const stream=client.messages.stream({model:MODEL,max_tokens:32000,system:SYSTEM,
      output_config:{effort:'medium',format:{type:'json_schema',schema:SCHEMA}},
      messages:[{role:'user',content:parts.join('\n\n')}]});
    const r=await stream.finalMessage();
    if(r.stop_reason==='refusal')return err('Claude סירב לבקשה',502);
    if(r.stop_reason==='max_tokens')return err('התשובה נקטעה. כדאי לנסות שוב.',502);
    const t=(r.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
    const out=JSON.parse(t);
    return Response.json({fixes:out.fixes||[],usage:r.usage?{in:r.usage.input_tokens,out:r.usage.output_tokens}:null});
  }catch(e){
    if(e instanceof Anthropic.AuthenticationError)return err('המפתח של Claude לא תקין. כדאי לבדוק אותו ב-Vercel.',502);
    if(e instanceof Anthropic.RateLimitError)return err('Claude עמוס כרגע. כדאי לנסות שוב בעוד דקה.',503);
    if(e instanceof Anthropic.APIConnectionError)return err('אין חיבור ל-Claude כרגע. כדאי לנסות שוב בעוד רגע.',503);
    if(e instanceof Anthropic.APIError)return err('שגיאה מ-Claude ('+e.status+'): '+e.message,502);
    return err('שגיאה: '+e.message,500);
  }
}
