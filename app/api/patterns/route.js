// בדיקת דפוסים בעבודות ישנות עם Claude. מקבל תיקונים שחזרו בכמה עבודות, ומחזיר דפוסים והצעות לכללים.
// ההצעות לא נשמרות כאן: הן מוצגות לליאת, ורק מה שאושר נכנס לזיכרון.
import Anthropic from '@anthropic-ai/sdk';

export const runtime='nodejs';
export const maxDuration=300;

const MODEL='claude-opus-5-5';
const SCHEMA={
  type:'object',additionalProperties:false,required:['patterns'],
  properties:{patterns:{type:'array',items:{type:'object',additionalProperties:false,required:['title','kind','explanation','rules'],
    properties:{
      title:{type:'string',description:'short Hebrew title of the pattern (up to 8 words)'},
      kind:{type:'string',enum:['recognition','spelling','terms','names','style','other']},
      explanation:{type:'string',description:'one or two plain Hebrew sentences: what the speech-to-text software gets wrong and how the transcriber fixes it'},
      rules:{type:'array',items:{type:'object',additionalProperties:false,required:['wrong','right','safe'],
        properties:{
          wrong:{type:'string',description:'exact text as it appears in the software output (max 3 words), taken from the given pairs'},
          right:{type:'string'},
          safe:{type:'boolean',description:'true only if the wrong text is never valid in the same form, so replacing it everywhere is safe'}
        }}}
    }}}}
};
const SYSTEM=`You analyse how a professional Hebrew transcriber corrects the output of speech-to-text software. You receive correction pairs (wrong -> right) that recurred in several different jobs, with the number of jobs, the number of occurrences, one example in context, and whether the system already has a rule for the pair.
Group the pairs into a few patterns (at most 8) by cause: recurring misrecognized terms, spelling or word-splitting habits, domain terms, names, style conventions. Explain each pattern briefly in plain Hebrew.
For each pattern list suggested rules ONLY from the given pairs (copy wrong and right exactly). Mark safe=true only when the wrong text would never be valid in that form elsewhere. Skip pairs that already have a rule. Never invent pairs, and never suggest anything for a pair that looks like a rewording of what the speaker said rather than a recognition or spelling error.`;

const err=(m,s)=>Response.json({error:m},{status:s});
export async function POST(req){
  if(!process.env.ANTHROPIC_API_KEY)return err('חסר מפתח של Claude (ANTHROPIC_API_KEY) בהגדרות של Vercel.',500);
  let body;try{body=await req.json();}catch(e){return err('בקשה לא תקינה',400);}
  const pairs=(body.pairs||[]).filter(p=>typeof p.wrong==='string'&&typeof p.right==='string').slice(0,150);
  if(!pairs.length)return Response.json({patterns:[]});
  const client=new Anthropic();
  try{
    const text='Pairs (wrong -> right | jobs | occurrences | existing rule | example):\n'+pairs.map(p=>`${p.wrong} -> ${p.right} | ${p.jobs} | ${p.count} | ${p.rule||'none'} | ${String(p.example||'').slice(0,160)}`).join('\n');
    const stream=client.messages.stream({model:MODEL,max_tokens:16000,system:SYSTEM,
      output_config:{effort:'medium',format:{type:'json_schema',schema:SCHEMA}},
      messages:[{role:'user',content:text}]});
    const r=await stream.finalMessage();
    if(r.stop_reason==='refusal')return err('Claude סירב לבקשה',502);
    if(r.stop_reason==='max_tokens')return err('התשובה נקטעה. כדאי לנסות שוב.',502);
    const t=(r.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
    const out=JSON.parse(t);
    return Response.json({patterns:out.patterns||[],usage:r.usage?{in:r.usage.input_tokens,out:r.usage.output_tokens}:null});
  }catch(e){
    if(e instanceof Anthropic.AuthenticationError)return err('המפתח של Claude לא תקין. כדאי לבדוק אותו ב-Vercel.',502);
    if(e instanceof Anthropic.RateLimitError)return err('Claude עמוס כרגע. כדאי לנסות שוב בעוד דקה.',503);
    if(e instanceof Anthropic.APIConnectionError)return err('אין חיבור ל-Claude כרגע. כדאי לנסות שוב בעוד רגע.',503);
    if(e instanceof Anthropic.APIError)return err('שגיאה מ-Claude ('+e.status+'): '+e.message,502);
    return err('שגיאה: '+e.message,500);
  }
}
