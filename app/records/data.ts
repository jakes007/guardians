import 'server-only';
import {isPublicFixture} from '@/lib/public-visibility';
import {createHash} from 'node:crypto';
import {services} from '@/lib/guardians';
import {clubResults,type EventData,type Sheet} from '@/lib/club-results';
import {competitionRanking,type CompetitionView} from '@/lib/competition-rankings';
import {matches,type Names,type Plan} from '@/lib/fixtures';
import {readTotals,type Requests} from '@/lib/match-totals';

const reportId=(key:string)=>createHash('sha256').update(key).digest('hex');
const cache=new Map<string,{until:number;value:Promise<Awaited<ReturnType<typeof readSeason>>>}>();
// The event update timestamp changes when a completed round is revised or reopened.
const finished=new Map<string,{stamp:string;rows:FirebaseFirestore.QueryDocumentSnapshot[]}>();
let listing:{until:number;value:ReturnType<typeof catalog>}|undefined;
async function catalog(){
  const snapshot=await services().db.collection('events').where('status','in',['Live','Round complete'])
    .select('name','start','plan','deleting','revision','status','publicHidden').get();
  return snapshot.docs.filter(d=>isPublicFixture(d)&&d.get('plan')&&/^\d{4}-/.test(d.get('start')))
    .sort((a,b)=>b.get('start').localeCompare(a.get('start')));
}
async function seasonListing(requested:string){
  if(!listing||listing.until<Date.now()){
    const value=catalog().catch(error=>{if(listing?.value===value)listing=undefined;throw error});
    listing={until:Date.now()+10000,value};
  }
  const docs=await listing.value;
  const years=[...new Set(docs.map(d=>String(d.get('start')).slice(0,4)))];
  const year=years.includes(requested)?requested:years[0]||'';
  return {docs:docs.filter(d=>d.get('start').startsWith(year)),year,years};
}
async function season(requested:string){
  const {docs,year,years}=await seasonListing(requested);
  const key=year+':'+(listing?.until??0);
  let hit=cache.get(key);
  if(!hit||hit.until<=Date.now()){
    const value=readSeason(docs).catch(error=>{
      if(cache.get(key)?.value===value)cache.delete(key);
      throw error;
    });
    if(cache.size>=8)cache.delete(cache.keys().next().value!);
    hit={until:listing?.until??Date.now(),value};
    cache.set(key,hit);
  }
  return {years,year,...await hit.value};
}

async function readSeason(docs:FirebaseFirestore.QueryDocumentSnapshot[],includeParticipants=false){
  const {db}=services();
  const names:Names={},ids=new Set<string>(),records:EventData[]=[];
  const reports=new Map<string,Requests[number]>();
  for(const doc of docs){
    const plan=doc.get('plan') as Plan;
    const stamp=doc.updateTime.seconds+':'+doc.updateTime.nanoseconds;
    const saved=finished.get(doc.id);
    const rows=saved?.stamp===stamp?saved.rows:
      (await doc.ref.collection('rounds').select('started','finished','results','manual','totalsV1').get()).docs;
    if(doc.get('status')==='Round complete'&&rows.every(r=>r.get('finished'))){
      if(finished.size>=256)finished.delete(finished.keys().next().value!);
      finished.set(doc.id,{stamp,rows});
    }
    const history:Record<number,Sheet>={};
    for(const row of rows){
      const results=row.get('results')||{},r=plan.rounds[Number(row.id)];
      if(!r||!Object.keys(results).length)continue;
      const sheet:Sheet={results,manual:row.get('manual')||{},finished:!!row.get('finished'),reports:{}};
      history[Number(row.id)]=sheet;
      if(includeParticipants)for(const id of (r.kind==='Round robin'?r.order:r.order.slice(0,r.count)))if(/^[a-f0-9-]{36}$/.test(id))ids.add(id);
      const started=row.get('started');
      for(const m of matches(r,results,sheet.manual)){
        const key=m.key;
        if(!results[key]||!m.a||!m.b)continue;
        for(const id of [m.a,m.b])if(/^[a-f0-9-]{36}$/.test(id))ids.add(id);
        if(!started)continue;
        const cacheKey=[doc.id,doc.get('revision'),started,key].join('/');
        const report=[doc.id,row.id,key,reportId(cacheKey)].join('.');
        sheet.reports![key]=report;
        reports.set(report,{ref:doc.ref.collection('games').doc(started+'_'+key),sheet,key,m,r,cacheKey,persisted:row.get('totalsV1')?.[key]});
      }
    }
    records.push({id:doc.id,name:doc.get('name'),start:doc.get('start'),plan,history});
  }
  if(ids.size){
    const people=await db.getAll(...Array.from(ids,id=>db.collection('players').doc(id)),{fieldMask:['firstName','surname']});
    for(const p of people)if(p.exists)names[p.id]=p.get('firstName')+' '+p.get('surname');
  }
  return {records,names,reports};
}

async function readRecords(requested:string,ranking:boolean){
  const {years,year,records,names,reports}=await season(requested);
  if(ranking){
    const excluded=new Map(records.map(e=>[e.id,new Set(e.plan.excluded)]));
    // Do not read visit logs for guest-only games or games between league-excluded players.
    await readTotals(services().db,[...reports.entries()].filter(([report,q])=>q.r.stats&&[q.m.a,q.m.b].some(id=>!!names[id]&&!excluded.get(report.split('.')[0])?.has(id))).map(([,q])=>q));
  }
  return {years,year,...clubResults(records,names)};
}

export async function records(requested:string,ranking:boolean){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return readRecords(requested,ranking);
  const {sharedLiveProjection}=await import('@/lib/live-projection');
  const year=/^\d{4}$/.test(requested)?requested:'';
  return sharedLiveProjection('records:'+year+':'+ranking,10000,()=>{listing=undefined;return readRecords(year,ranking)},true);
}

// Competition views only fetch the selected event's history/totals on a cold request.
// Reuse the current annual snapshot if the club/results view already loaded it.
const competitionCache=new Map<string,{until:number;value:Promise<{event:EventData;names:Names;requests:Requests}>}>();
async function competitionSnapshot(doc:FirebaseFirestore.QueryDocumentSnapshot,year:string){
  const id=doc.id;
  const key=id+':'+(listing?.until??0);
  let hit=competitionCache.get(key);
  if(!hit||hit.until<=Date.now()){
    const value=(async()=>{
      const warmed=cache.get(year+':'+(listing?.until??0));
      const reuse=!!warmed&&warmed.until>Date.now();
      const all=reuse?await warmed!.value:await readSeason([doc],true);
      // The catalog is current; a cached annual snapshot might precede a newly created event.
      const data=all.records.some(e=>e.id===id)?all:await readSeason([doc],true);
      const event=data.records.find(e=>e.id===id)!;
      const names={...data.names};
      if(reuse&&data===all){
        const ids=[...new Set(Object.keys(event.history).flatMap(k=>{
          const r=event.plan.rounds[Number(k)];
          return r.kind==='Round robin'?r.order:r.order.slice(0,r.count);
        }))].filter(id=>/^[a-f0-9-]{36}$/.test(id)&&!Object.hasOwn(names,id));
        if(ids.length){
          const db=services().db,players=await db.getAll(...ids.map(id=>db.collection('players').doc(id)),{fieldMask:['firstName','surname']});
          for(const p of players)if(p.exists)names[p.id]=p.get('firstName')+' '+p.get('surname');
        }
      }
      const requests=[...data.reports.entries()].filter(([report])=>report.startsWith(id+'.')).map(([,q])=>q);
      return {event,names,requests};
    })().catch(error=>{if(competitionCache.get(key)?.value===value)competitionCache.delete(key);throw error});
    if(competitionCache.size>=16)competitionCache.delete(competitionCache.keys().next().value!);
    hit={until:listing?.until??Date.now(),value};competitionCache.set(key,hit);
  }
  return hit.value;
}
async function readCompetitionRecords(requested:string,eventId:string){
  const {docs,year,years}=await seasonListing(requested);
  const events=docs.map(d=>({id:d.id,name:String(d.get('name')),start:String(d.get('start'))}));
  const chosen=docs.find(d=>d.id===eventId)??docs[0];
  const competition:CompetitionView={events,selected:null};
  if(chosen){
    const {event,names,requests}=await competitionSnapshot(chosen,year);
    // Include league-excluded rounds here: the flag applies only to annual club statistics.
    await readTotals(services().db,requests);
    competition.selected=competitionRanking(event,names);
  }
  return {years,year,competition};
}

export async function competitionRecords(requested:string,eventId:string){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return readCompetitionRecords(requested,eventId);
  const {sharedLiveProjection}=await import('@/lib/live-projection');
  const year=/^\d{4}$/.test(requested)?requested:'',id=/^[a-f0-9]{64}$/.test(eventId)?eventId:'';
  return sharedLiveProjection('competition:'+year+':'+id,10000,()=>{listing=undefined;return readCompetitionRecords(year,id)},true);
}

// Resolve only published results. Validate identifiers before constructing references.
export async function reportStats(year:string,report:string){
  if(typeof year!=='string'||!/^\d{4}$/.test(year)||typeof report!=='string'||report.length>180)return null;
  const parsed=/^([a-f0-9]{64})\.(\d{1,2})\.(\d+-\d+|[pk]\d+)\.([a-f0-9]{64})$/.exec(report);
  if(!parsed)return null;
  const [,id,index,key,stamp]=parsed;
  const cached=cache.get(year+':'+(listing?.until??0));
  let q=cached&&cached.until>Date.now()?(await cached.value).reports.get(report):undefined;
  const {db}=services();
  if(q){
    const doc=await db.collection('events').doc(id).get();
    if(!doc.exists||!isPublicFixture(doc))return null;
  }
  if(!q){
    // A cold stats request only needs its event and round, never a season scan.
    const ref=db.collection('events').doc(id);
    const [doc,row]=await db.getAll(ref,ref.collection('rounds').doc(index),
      {fieldMask:['status','deleting','publicHidden','start','plan','revision','started','results','manual','finished','totalsV1']});
    if(!doc.exists||!row.exists||!isPublicFixture(doc)||!['Live','Round complete'].includes(doc.get('status'))||
       !String(doc.get('start')).startsWith(year))return null;
    const started=row.get('started'),r=(doc.get('plan') as Plan)?.rounds[Number(index)];
    const cacheKey=[id,doc.get('revision'),started,key].join('/');
    if(!started||!r||reportId(cacheKey)!==stamp)return null;
    const sheet:Sheet={manual:row.get('manual')||{},results:row.get('results')||{},finished:!!row.get('finished')};
    if(!sheet.results[key])return null;
    const m=matches(r,sheet.results,sheet.manual).find(m=>m.key===key&&m.a&&m.b);
    if(!m)return null;
    q={ref:ref.collection('games').doc(started+'_'+key),sheet,key,m,r,cacheKey,persisted:row.get('totalsV1')?.[key]};
  }
  await readTotals(db,[q]);
  return q.sheet.totals?.[q.key]??null;
}
