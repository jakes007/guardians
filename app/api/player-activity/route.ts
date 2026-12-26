import {sameOrigin} from '@/lib/admin-security';
import {currentPlayer} from '@/lib/guardians';
import {clearMemberCookies,recordMemberActivity} from '@/lib/member-session-store';
import {memberTouchMs} from '@/lib/member-session-policy';
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request){
  if(!await sameOrigin())return new Response(null,{status:403,headers});
  if(Number(request.headers.get('content-length'))>256)return new Response(null,{status:400,headers});
  const body=await request.json().catch(()=>null),ageMs=body?.ageMs;
  if(!Number.isSafeInteger(ageMs)||ageMs<0||ageMs>memberTouchMs+5000)return new Response(null,{status:400,headers});
  try{
    const activity=await recordMemberActivity(ageMs);
    if(!activity){await clearMemberCookies();return new Response(null,{status:401,headers})}
    return Response.json(activity,{headers});
  }catch{return new Response(null,{status:503,headers})}
}
export async function DELETE(){
  if(!await sameOrigin())return new Response(null,{status:403,headers});
  try{
    const player=await currentPlayer(true);
    if(player)return Response.json({idleExpiresAt:player.sessionIdleExpiresAt},{status:409,headers});
    await clearMemberCookies();
    return new Response(null,{status:204,headers});
  }catch{return new Response(null,{status:503,headers})}
}
