import 'server-only';
import {createHash} from 'node:crypto';
import {FieldPath,type Firestore} from 'firebase-admin/firestore';
import {requireAdmin,requirePlayer,services} from '@/lib/guardians';
import {matches,type Plan} from '@/lib/fixtures';
import type {Sheet} from '@/lib/club-results';
import {readTotals,type Requests} from '@/lib/match-totals';
import {clubDay} from '@/lib/ledger';

export async function readPlayerLedger(db:Firestore,id:string){
  const share=new FieldPath('shares',id);
  const docs=await db.collection('clubLedger').where(share,'!=',null)
    .select(share,'kind','day','category','created','voidedAt','note').get();
  return docs.docs.flatMap(doc=>{
    const cents=doc.get(share),category=doc.get('category');
    if(doc.get('voidedAt')||!Number.isSafeInteger(cents)||!['Member subs','Wine bill'].includes(category))return [];
    return [{opening:doc.get('kind')==='Opening balance',category:String(category),day:String(doc.get('day')||clubDay(doc.get('created'))),created:Number(doc.get('created')),cents:Number(cents),...(doc.get('kind')==='Additional charge'?{description:String(doc.get('note')||'Additional charge')}: {})}];
  }).sort((a,b)=>a.day.localeCompare(b.day)||a.created-b.created);
}

async function nights(db:Firestore,id:string){
  const events=await db.collection('events').where('ids','array-contains',id)
    .select('plan','name','start','revision','deleting','status').get();
  const opponents=new Set<string>(),requests:Requests=[];
  const nights=await Promise.all(events.docs.filter(d=>!d.get('deleting')&&d.get('status')!=='Draft').map(async doc=>{
    const plan=doc.get('plan') as Plan|undefined;
    const refs=plan?.rounds.flatMap((r,i)=>r.order.includes(id)?[doc.ref.collection('rounds').doc(String(i))]:[])||[];
    const rounds=refs.length?await db.getAll(...refs,{fieldMask:['started','finished','manual','results','totalsV1']}):[];
    const games=rounds.flatMap(row=>{
      if(!row.exists||!plan)return [];
      const r=plan.rounds[Number(row.id)],started=row.get('started');
      const sheet:Sheet={results:row.get('results')||{},manual:row.get('manual')||{},finished:!!row.get('finished')};
      return matches(r,sheet.results,sheet.manual).flatMap(m=>{
        const key=m.key,score=sheet.results[key];
        if(!score||!m.a||!m.b||(m.a!==id&&m.b!==id))return [];
        const left=m.a===id,other=left?m.b:m.a;
        const guest=plan.guests[other];
        if(!guest&&/^[a-f0-9-]{36}$/.test(other))opponents.add(other);
        if(started)requests.push({ref:doc.ref.collection('games').doc(started+'_'+key),sheet,key,m,r,
          cacheKey:[doc.id,doc.get('revision'),started,key].join('/'),persisted:row.get('totalsV1')?.[key]});
        return [{sheet,key,left,other,guest,round:Number(row.id)+1,format:r.game,
          stage:r.kind==='Round robin'?m.label:r.stages[m.stage].name,
          won:left?score.a:score.b,lost:left?score.b:score.a}];
      });
    });
    return {name:String(doc.get('name')),start:String(doc.get('start')),live:doc.get('status')==='Live',games};
  }));
  const [people]=await Promise.all([opponents.size?db.getAll(...Array.from(opponents,key=>db.collection('players').doc(key)),{fieldMask:['firstName','surname']}):[],readTotals(db,requests)]);
  const names=new Map(people.filter(d=>d.exists).map(d=>[d.id,d.get('firstName')+' '+d.get('surname')]));
  return nights.sort((a,b)=>b.start.localeCompare(a.start)).map(({games,...event})=>({...event,
    games:games.map(({sheet,key,left,other,guest,...g})=>({...g,opponent:guest||names.get(other)||'Former player',
      stats:sheet.totals?.[key]?.[left?0:1]??null}))
  }));
}

export async function playerData(){
  return personal(await requirePlayer());
}

export async function playerDashboardData(openInbox=false){
  const member=await requirePlayer(openInbox);
  return {data:await personal(member,true),pushOwner:createHash('sha256').update('push:player:'+member.uid).digest('hex')};
}

export async function previewData(playerId:string){
  await requireAdmin();
  if(!/^[a-f0-9-]{36}$/.test(playerId))return null;
  const db=services().db;
  const [doc]=await db.getAll(db.collection('players').doc(playerId),{fieldMask:['firstName','surname']});
  if(!doc.exists)return null;
  return personal({playerId,name:[doc.get('firstName'),doc.get('surname')].join(' ')});
}

async function personal(member:{name:string;playerId:string},compact=false){
  const db=services().db,id=member.playerId;
  const finances=async()=>{
    if(compact){
      try{
        const {decodeLedgerSummary,ledgerSummaryPath,memberLedgerBalances}=await import('@/lib/ledger-summary');
        const doc=await db.doc(ledgerSummaryPath).get(),summary=decodeLedgerSummary(doc.data());
        if(summary&&(await db.collection('clubLedger').orderBy('created','desc').count().get()).data().count===Object.keys(summary.index).length){
          const balances=memberLedgerBalances(summary,id);
          // Only this authenticated member's two numeric balances leave the server.
          if(balances.every(Number.isSafeInteger))return {entries:[] as Awaited<ReturnType<typeof readPlayerLedger>>,balances,entriesLoaded:false};
        }
      }catch{/* Use the original exact individual ledger query if rollup unavailable. */}
    }
    return {entries:await readPlayerLedger(db,id),balances:null,entriesLoaded:true};
  };
  const [events,finance]=await Promise.all([nights(db,id),finances()]);
  return {name:member.name,events,...finance};
}
export type Personal=Awaited<ReturnType<typeof playerData>>;
