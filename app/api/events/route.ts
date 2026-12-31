import {isPublicFixture} from '@/lib/public-visibility';
import {hasConnectedBoard,hasPublicLiveFixture} from '@/lib/live-boards';
import {services} from '@/lib/guardians';
import {clubDay} from '@/lib/ledger';
import {isSinglesEvent} from '@/lib/fixtures';

export async function GET(request:Request){
  const live=new URL(request.url).searchParams.has('live');
  const events=services().db.collection('events');
  const headers={'Cache-Control':'no-store','Vercel-CDN-Cache-Control':'public, s-maxage=15'};
  if(live)return Response.json(await hasConnectedBoard(),{headers:{...headers,'Vercel-CDN-Cache-Control':'public, s-maxage=5'}});
  if(new URL(request.url).searchParams.has('fixtures-live')){
    return Response.json(await hasPublicLiveFixture(),{headers});
  }
  const archive=new URL(request.url).searchParams.has('archive');
  const today=clubDay(Date.now());
  const docs=await events.where('status','in',archive?['Round complete']:['Live','Draft'])
    .select('name','start','boards','status','format','published','publicHidden','participantType','active','scheduleStartedAt','secret.salt','deleting').get();
  const rows=docs.docs.flatMap(d=>{
    if(!isPublicFixture(d))return [];
    const doubles=['Doubles','Teams'].includes(d.get('participantType'))&&(d.get('participantType')==='Doubles'&&!!d.get('secret')?.salt||d.get('status')==='Draft'&&d.get('active')===-1||d.get('status')==='Live'&&d.get('active')===0&&Number(d.get('scheduleStartedAt'))>0);
    if(!isSinglesEvent(d.get('participantType'))&&!doubles||!['Live','Draft','Round complete'].includes(d.get('status')))return [];
    const start=String(d.get('start')),active=d.get('status')==='Live';
    const complete=d.get('status')==='Round complete';
    if(complete!==archive)return [];
    if(!active&&!complete&&(d.get('published')!==true||start.slice(0,10)<today))return [];
    // Project only the configured count. Schedule-only events have no live scorer.
    const boards=d.get('boards');
    const scoring=isSinglesEvent(d.get('participantType'))||(d.get('participantType')==='Doubles'&&!!d.get('secret')?.salt);
    const boardCount=scoring&&Array.isArray(boards)?boards.length:0;
    return [{boardCount,name:String(d.get('name')),start,format:(doubles?d.get('participantType')+' | ':'')+String(d.get('format')||''),complete,active,id:d.id}];
  }).sort((a,b)=>Number(a.complete)-Number(b.complete)||Number(b.active)-Number(a.active)||(a.complete?b.start.localeCompare(a.start):a.start.localeCompare(b.start)));
  return Response.json(rows,{headers});
}
