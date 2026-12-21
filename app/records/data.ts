import 'server-only';
import {createHash} from 'node:crypto';
import {services} from '@/lib/guardians';
import {clubResults,type EventData,type Sheet} from '@/lib/club-results';
import {matches,type Names,type Plan} from '@/lib/fixtures';
import {readTotals,type Requests} from '@/lib/match-totals';

const reportId=(key:string)=>createHash('sha256').update(key).digest('hex');
const cache=new Map<string,{until:number;value:Promise<Awaited<ReturnType<typeof readSeason>>>}>();
// The event update timestamp changes when a completed round is revised or reopened.
const finished=new Map<string,{stamp:string;rows:FirebaseFirestore.QueryDocumentSnapshot[]}>();
let listing:{until:number;value:ReturnType<typeof catalog>}|undefined;
async function catalog(){
  const snapshot=await services().db.collection('events').where('status','in',['Live','Round complete'])
    .select('name','start','plan','deleting','revision','status').get();
  return snapshot.docs.filter(d=>!d.get('deleting')&&d.get('plan')&&/^\d{4}-/.test(d.get('start')))
    .sort((a,b)=>b.get('start').localeCompare(a.get('start')));
}
async function season(requested:string){
  if(!listing||listing.until<Date.now()){
    const value=catalog().catch(error=>{if(listing?.value===value)listing=undefined;throw error});
    listing={until:Date.now()+10000,value};
  }
  const docs=await listing.value;
  const years=[...new Set(docs.map(d=>String(d.get('start')).slice(0,4)))];
  const year=years.includes(requested)?requested:years[0]||'';
  const key=year;
  let hit=cache.get(key);
  if(!hit||hit.until<=Date.now()){
    const value=readSeason(docs.filter(d=>d.get('start').startsWith(year))).catch(error=>{
      if(cache.get(key)?.value===value)cache.delete(key);
      throw error;
    });
    if(cache.size>=8)cache.delete(cache.keys().next().value!);
    hit={until:listing?.until??Date.now(),value};
    cache.set(key,hit);
  }
  return {years,year,...await hit.value};
}

async function readSeason(docs:FirebaseFirestore.QueryDocumentSnapshot[]){
  const {db}=services();
  const names:Names={},ids=new Set<string>(),records:EventData[]=[];
  const reports=new Map<string,Requests[number]>();
  for(const doc of docs){
    const plan=doc.get('plan') as Plan;
    const stamp=doc.updateTime.seconds+':'+doc.updateTime.nanoseconds;
    const saved=finished.get(doc.id);
    const rows=saved?.stamp===stamp?saved.rows:
      (await doc.ref.collection('rounds').select('started','finished','results','manual').get()).docs;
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
      const started=row.get('started');
      for(const m of matches(r,results,sheet.manual)){
        const key=m.key;
        if(!results[key]||!m.a||!m.b)continue;
        for(const id of [m.a,m.b])if(/^[a-f0-9-]{36}$/.test(id))ids.add(id);
        if(!started)continue;
        const cacheKey=[doc.id,doc.get('revision'),started,key].join('/');
        const report=[doc.id,row.id,key,reportId(cacheKey)].join('.');
        sheet.reports![key]=report;
        reports.set(report,{ref:doc.ref.collection('games').doc(started+'_'+key),sheet,key,m,r,cacheKey});
      }
    }
    records.push({name:doc.get('name'),start:doc.get('start'),plan,history});
  }
  if(ids.size){
    const people=await db.getAll(...Array.from(ids,id=>db.collection('players').doc(id)),{fieldMask:['firstName','surname']});
    for(const p of people)if(p.exists)names[p.id]=p.get('firstName')+' '+p.get('surname');
  }
  return {records,names,reports};
}

export async function records(requested:string,ranking:boolean){
  const {years,year,records,names,reports}=await season(requested);
  if(ranking)await readTotals(services().db,[...reports.values()].filter(q=>q.r.stats));
  return {years,year,...clubResults(records,names)};
}

// Resolve only published results. Validate identifiers before constructing references.
export async function reportStats(year:string,report:string){
  if(typeof year!=='string'||!/^\d{4}$/.test(year)||typeof report!=='string'||report.length>180)return null;
  const parsed=/^([a-f0-9]{64})\.(\d{1,2})\.(\d+-\d+|[pk]\d+)\.([a-f0-9]{64})$/.exec(report);
  if(!parsed)return null;
  const [,id,index,key,stamp]=parsed;
  const cached=cache.get(year);
  let q=cached&&cached.until>Date.now()?(await cached.value).reports.get(report):undefined;
  const {db}=services();
  if(!q){
    // A cold stats request only needs its event and round, never a season scan.
    const ref=db.collection('events').doc(id);
    const [doc,row]=await db.getAll(ref,ref.collection('rounds').doc(index),
      {fieldMask:['status','deleting','start','plan','revision','started','results','manual','finished']});
    if(!doc.exists||!row.exists||doc.get('deleting')||!['Live','Round complete'].includes(doc.get('status'))||
       !String(doc.get('start')).startsWith(year))return null;
    const started=row.get('started'),r=(doc.get('plan') as Plan)?.rounds[Number(index)];
    const cacheKey=[id,doc.get('revision'),started,key].join('/');
    if(!started||!r||reportId(cacheKey)!==stamp)return null;
    const sheet:Sheet={manual:row.get('manual')||{},results:row.get('results')||{},finished:!!row.get('finished')};
    if(!sheet.results[key])return null;
    const m=matches(r,sheet.results,sheet.manual).find(m=>m.key===key&&m.a&&m.b);
    if(!m)return null;
    q={ref:ref.collection('games').doc(started+'_'+key),sheet,key,m,r,cacheKey};
  }
  await readTotals(db,[q]);
  return q.sheet.totals?.[q.key]??null;
}
