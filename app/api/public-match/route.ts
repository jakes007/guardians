import {publicMatchHistory} from '@/lib/live-boards';
const pending=new Map<string,ReturnType<typeof publicMatchHistory>>();
export async function GET(request:Request){
  const params=new URL(request.url).searchParams,id=params.get('event')||'',index=params.get('round')||'',game=params.get('game')||'';
  if(!/^[a-f0-9]{64}$/.test(id)||!/^\d{1,2}$/.test(index)||!/^[a-f0-9]{20}-(\d+-\d+|[pk]\d+)$/.test(game))return new Response(null,{status:400});
  const key=[id,index,game].join('/');
  let work=pending.get(key);
  if(!work){work=publicMatchHistory(id,Number(index),game).finally(()=>pending.delete(key));pending.set(key,work)}
  return Response.json(await work,{headers:{'Cache-Control':'no-store','Vercel-CDN-Cache-Control':'public, s-maxage=2'}});
}
