import {createHmac} from 'node:crypto';
import {sameOrigin} from '@/lib/admin-security';
import {validScope,validViewerId,verifyViewerTicket} from '@/lib/viewer-presence-policy';
import {recordViewer,viewerCounts,viewerDatabaseUrl,viewerKey} from '@/lib/viewer-presence';

export const dynamic='force-dynamic';
const noStore={'Cache-Control':'no-store'};
const requests=new Map<string,{minute:number;count:number}>();
function allow(request:Request){
  const minute=Math.floor(Date.now()/60000),ip=request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'local';
  const id=createHmac('sha256',viewerKey()).update(ip).digest('hex'),prior=requests.get(id);
  const count=prior?.minute===minute?prior.count:0;
  if(count>=180)return false;
  if(requests.size>=1000)for(const [k,v] of requests)if(v.minute!==minute)requests.delete(k);
  if(requests.size<1000||requests.has(id))requests.set(id,{minute,count:count+1});
  else return false;
  return true;
}

export async function GET(){
  if(!viewerDatabaseUrl())return new Response(null,{status:503,headers:noStore});
  try{return Response.json(await viewerCounts(),{headers:{...noStore,'Vercel-CDN-Cache-Control':'public, s-maxage=15'}})}
  catch{return new Response(null,{status:503,headers:noStore})}
}

export async function POST(request:Request){
  if(!viewerDatabaseUrl()||!await sameOrigin())return new Response(null,{status:403,headers:noStore});
  if(Number(request.headers.get('content-length'))>10000)return new Response(null,{status:400,headers:noStore});
  const text=await request.text().catch(()=>''),body=text.length<=10000?(()=>{try{return JSON.parse(text)}catch{return null}})():null;
  if(!body||!validViewerId(body.id)||!validScope(body.scope)||!['join','leave'].includes(body.action)||
    !verifyViewerTicket(body.ticket,body.scope,viewerKey(),Date.now(),body.action==='leave'))return new Response(null,{status:400,headers:noStore});
  if(!allow(request))return new Response(null,{status:429,headers:noStore});
  try{await recordViewer(body.id,body.scope,body.action==='leave');return new Response(null,{status:204,headers:noStore})}
  catch{return new Response(null,{status:503,headers:noStore})}
}
