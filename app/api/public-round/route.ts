import {publicRound} from '@/lib/live-boards';

const pending=new Map<string,ReturnType<typeof publicRound>>();
export async function GET(request:Request){
  const id=new URL(request.url).searchParams.get('event')||'';
  if(!/^[a-f0-9]{64}$/.test(id))return new Response(null,{status:400});
  let task=pending.get(id);
  if(!task){
    task=publicRound(id).finally(()=>pending.delete(id));
    pending.set(id,task);
  }
  return Response.json(await task,{headers:{
    'Cache-Control':'no-store','Vercel-CDN-Cache-Control':'public, s-maxage=1'
  }});
}
