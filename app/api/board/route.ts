import {availableEvents,join,leave,liveRound,openMatch,record,reviewFrames} from '../../board/actions';
import {sameOrigin} from '@/lib/admin-security';

// Stable URL for installed tablets, including across new deployments.
export async function POST(request:Request){
  if(!await sameOrigin())return new Response(null,{status:403});
  const invalid=()=>new Response(null,{status:400});
  if(request.headers.get('content-type')!=='application/json'||Number(request.headers.get('content-length'))>4096)return invalid();
  const body=await request.json().catch(()=>null);
  if(!Array.isArray(body)||JSON.stringify(body).length>4096)return invalid();
  const [action,id,a,b,c,d,e]=body;
  const reply=(value:unknown)=>Response.json(value,{headers:{'Cache-Control':'private, no-store'}});
  if(action==='events'){if(id!==undefined&&(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)))return invalid();return reply(await availableEvents(id));}
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))return invalid();
  switch(action){
    case 'live':return reply(await liveRound(id,typeof a==='number'?a:undefined));
    case 'join':return reply(await join(id,a,b));
    case 'leave':return reply(await leave(id));
    case 'open':
      if(typeof b!=='string'||!Number.isInteger(c))return invalid();
      return reply(await openMatch(id,a,b,c));
    case 'review':
      if(!Number.isInteger(a)||typeof b!=='string')return invalid();return reply(await reviewFrames(id,a,b));
    case 'record':
      if(typeof b!=='string'||typeof c!=='string'||!Number.isInteger(d)||!e||typeof e.type!=='string')return invalid();
      return reply(await record(id,a,b,c,d,e));
    default:return invalid();
  }
}
