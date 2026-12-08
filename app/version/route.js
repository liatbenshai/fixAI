// הגרסה של האתר כפי שהוא עכשיו בשרת
export const dynamic='force-static';
export function GET(){return new Response(process.env.NEXT_PUBLIC_BUILD||'',{headers:{'content-type':'text/plain','cache-control':'no-store'}});}
