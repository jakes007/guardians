import {hasConnectedBoard} from '@/lib/live-boards';
import {services} from '@/lib/guardians';
import {clubDay} from '@/lib/ledger';

export async function GET(request:Request){
  const live=new URL(request.url).searchParams.has('live');
  const events=services().db.collection('events');
  const headers={'Cache-Control':'no-store','Vercel-CDN-Cache-Control':'public, s-maxage=15'};
  if(live)return Response.json(await hasConnectedBoard(),{headers:{...headers,'Vercel-CDN-Cache-Control':'public, s-maxage=5'}});
  const docs=await events.where('status','in',['Live','Draft']).select('name','start','status','format','published').get();
  const today=clubDay(Date.now());
  const rows=docs.docs.flatMap(d=>{
    const start=String(d.get('start')),active=d.get('status')==='Live';
    if(!active&&(d.get('published')!==true||start.slice(0,10)<today))return [];
    return [{name:String(d.get('name')),start,format:String(d.get('format')||''),id:active?d.id:null}];
  }).sort((a,b)=>Number(!!b.id)-Number(!!a.id)||a.start.localeCompare(b.start));
  return Response.json(rows,{headers});
}
