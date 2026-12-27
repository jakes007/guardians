'use server';
import {afterLiveMutation,notifyLiveChange} from '@/lib/live-change';
import {traceCost} from '@/lib/cost-trace';
import {boardPresenceLease,stationPresenceIdle} from '@/lib/live-change-policy';
import {summarizeMatch,storeBoundedMatchTotal} from '@/lib/stored-match-totals';

import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {cookies,headers} from 'next/headers';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,sameOrigin,digest,secureCookie} from '@/lib/admin-security';
import {roundPrefix} from '@/lib/live-boards';
import {isScoringEvent,matches,validScore,type Plan,type Names,type Results} from '@/lib/fixtures';
import {applyCommand,newGame,tally,fromVisits,replayVisits,type Game,type Command,type Leg} from '@/lib/scoring';
import {legFrame,type StatsFrame} from '@/lib/match-stats';

const cookie=(id:string)=>'__Host-board-'+id;
const lease=boardPresenceLease;
function event(id:string){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid event');
  return services().db.doc('events/'+id);
}

export async function availableEvents(id?:string){
  const db=services().db;
  const docs=id&&/^[a-f0-9]{64}$/.test(id)?[await event(id).get()]:(await db.collection('events').where('status','==','Live')
    .select('name','start','active','boards','format','participantType','publicHidden','status','deleting','secret.salt').get()).docs;
  return docs.filter(d=>d.exists&&!d.get('deleting')&&d.get('status')==='Live'&&isScoringEvent(d.get('participantType'))&&(d.get('participantType')!=='Doubles'||!!d.get('secret')?.salt)&&d.get('active')>=0&&(id||d.get('publicHidden')!==true)).map(d=>({
    id:d.id,name:d.get('publicHidden')===true?'Private competition':String(d.get('name')),start:d.get('publicHidden')===true?'':String(d.get('start')),
    boards:d.get('boards') as number[],round:Number(d.get('active'))+1
  })).sort((a,b)=>b.start.localeCompare(a.start));
}

async function identity(id:string){
  const raw=(await cookies()).get(cookie(id))?.value;
  if(!raw||!/^[123]\.[a-f0-9]{64}$/.test(raw))return null;
  return {owner:digest(raw),board:Number(raw[0])};
}
type Session=NonNullable<Awaited<ReturnType<typeof identity>>>;
function slot(id:string,board:number){
  return event(id).collection('stations').doc(String(board));
}
function authorized(session:Session,station:FirebaseFirestore.DocumentSnapshot,doc:FirebaseFirestore.DocumentSnapshot){
  return isScoringEvent(doc.get('participantType'))&&doc.get('status')==='Live'&&!doc.get('deleting')&&!!doc.get('secret')?.salt&&station.get('owner')===session.owner&&station.get('expires')>Date.now()&&
    station.get('salt')===doc.get('secret')?.salt&&doc.get('boards')?.includes(session.board);
}

export async function join(id:string,board:number,password:string){return traceCost('board.join',async cost=>{
  if(!await sameOrigin()||![1,2,3].includes(board)||typeof password!=='string'||password.length>128)return false;
  const ref=event(id);
  const ip=(await headers()).get('x-vercel-forwarded-for')||'local';
  if(!await allowAttempt('board:'+id+':'+ip,25))return false;
  cost.read();const secret=(await ref.get()).get('secret');
  if(!secret?.salt||!secret.hash||!timingSafeEqual(Buffer.from(secret.hash,'hex'),scryptSync(password,secret.salt,32,{N:16384})))return false;
  const token=board+'.'+randomBytes(32).toString('hex');
  const old=await identity(id);
  const joined=await services().db.runTransaction(async tx=>{
    cost.attempt();cost.read(2);
    const [doc,station]=await tx.getAll(ref,slot(id,board));
    if(!isScoringEvent(doc.get('participantType'))||doc.get('status')!=='Live'||doc.get('deleting')||doc.get('secret')?.salt!==secret.salt||!(doc.get('active')>=0)||!doc.get('boards').includes(board))return false;
    if(station.get('salt')===secret.salt&&station.get('seen')>Date.now()-lease&&
       station.get('expires')>Date.now()&&station.get('owner')!==old?.owner)return false;
    cost.write();tx.set(station.ref,{owner:digest(token),salt:secret.salt,expires:Date.now()+43200000,seen:Date.now()});
    return true;
  });
  if(joined){(await cookies()).set(cookie(id),token,{...secureCookie,maxAge:43200});await notifyLiveChange(false,true)}
  return joined;
})}

export async function leave(id:string){return traceCost('board.leave',async cost=>{
  if(!await sameOrigin())return false;
  const session=await identity(id);
  if(!session)return true;
  await services().db.runTransaction(async tx=>{
    cost.attempt();cost.read();const station=await tx.get(slot(id,session.board));
    if(station.get('owner')===session.owner){cost.write();tx.update(station.ref,{owner:'',expires:0,seen:0})}
  });
  (await cookies()).set(cookie(id),'',{...secureCookie,maxAge:0});
  await notifyLiveChange(false,true);
  return true;
})}

type Claim={paused?:boolean;board:number;token?:string;version?:number;game?:Game};
type Claims=Record<string,Claim>;

export async function liveRound(id:string,knownRevision?:number){return traceCost('board.live',async cost=>{
  const session=await identity(id);
  if(!session)return null;
  const ref=event(id);
  let recoveredPresence=false;
  const live=await services().db.runTransaction(async tx=>{
    recoveredPresence=false;cost.attempt();cost.read(2);
    const [doc,station]=await tx.getAll(ref,slot(id,session.board));
    if(!authorized(session,station,doc))return null;
    const index=Number(doc.get('active'));
    if(index<0)return null;
    cost.read();const row=await tx.get(ref.collection('rounds').doc(String(index)));
    if(!row.exists||row.get('finished'))return null;
    const now=Date.now(),seen=station.get('seen');
    if(seen<now-15000){recoveredPresence=stationPresenceIdle(seen,now);cost.write();tx.update(station.ref,{seen:now})}
    const plan:Plan=doc.get('plan'),claims:Claims=row.get('claims')||{};
    const mine=Object.entries(claims).find(([,c])=>c.board===session.board);
    return {name:plan.name,index,roundId:roundPrefix(id,index,row.get('started')),revision:Number(doc.get('revision')),plan,board:session.board,
      results:row.get('results') as Results,manual:row.get('manual') as Names,
      claims:Object.fromEntries(Object.entries(claims).map(([key,c])=>[key,{board:c.board,mine:c.board===session.board}])),
      current:mine?{key:mine[0],paused:!!mine[1].paused,token:mine[1].token||'legacy',version:mine[1].version||0,game:mine[1].game||newGame()}:null};
  });
  if(!live)return null;
  if(recoveredPresence)await notifyLiveChange(false,true);
  const {plan,...state}=live;
  const r=plan.rounds[live.index];
  const names:Names={};
  if(knownRevision!==live.revision){
    const registered=r.order.filter(v=>!plan.guests[v]);
    if(registered.length){
      cost.read(registered.length);const docs=await services().db.getAll(...registered.map(v=>services().db.doc('players/'+v)),{fieldMask:['firstName','surname']});
      for(const p of docs)names[p.id]=p.exists?p.get('firstName')+' '+p.get('surname'):'Removed player';
    }
    for(const v of r.order)if(plan.guests[v])names[v]=plan.guests[v];
  }
  return {...state,r,names,lineups:plan.lineups??null};
})}

export async function openMatch(id:string,index:number,key:string,revision:number,target?:number){return traceCost('board.open',async cost=>{
  if(!await sameOrigin())return false;
  if(target!==undefined)await requireAdmin();
  const session=target===undefined?await identity(id):null;
  const board=target??session?.board;
  if(!board||![1,2,3].includes(board)||!Number.isInteger(index)||index<0)return false;
  const ref=event(id);
  return afterLiveMutation(services().db.runTransaction(async tx=>{
    cost.attempt();cost.read(3);
    const [doc,station,row]=await tx.getAll(ref,slot(id,board),ref.collection('rounds').doc(String(index)));
    if(!isScoringEvent(doc.get('participantType'))||!doc.get('secret')?.salt||doc.get('revision')!==revision||doc.get('active')!==index||!row.exists||row.get('finished')||
       !doc.get('boards').includes(board)||!station.exists||station.get('expires')<=Date.now()||
       station.get('salt')!==doc.get('secret')?.salt)return false;
    if(session?!authorized(session,station,doc):station.get('seen')<Date.now()-lease)return false;
    const round=(doc.get('plan') as Plan).rounds[index];
    const list=matches(round,row.get('results'),row.get('manual'));
    const match=list.find(v=>v.key===key),claims:Claims=row.get('claims')||{};
    if(!match?.a||!match.b||row.get('results')[key]||claims[key]?.board)return false;
    if(list.some(m=>claims[m.key]?.board&&(claims[m.key].board===board||[m.a,m.b].includes(match.a)||[m.a,m.b].includes(match.b))))return false;
    claims[key]={board,token:randomBytes(16).toString('hex'),version:claims[key]?.version||0,game:claims[key]?.game||newGame()};
    cost.write();tx.update(row.ref,{claims});
    return true;
  }), v=>v===true,false);
})}

// Coalesce independent tablet visits on this worker. Firestore still arbitrates
// across workers, admin edits and connections that change hands.
type VisitRequest={session:Session;key:string;token:string;version:number;command:Command;resolve:(ok:boolean)=>void;reject:(err:unknown)=>void};
const queues=new Map<string,VisitRequest[]>();
async function flushVisits(id:string,index:number,queue:VisitRequest[]){
  const ref=event(id),round=ref.collection('rounds').doc(String(index));
  while(queue.length){
    const batch=queue.splice(0,3);
    try{
      const boards=[...new Set(batch.map(x=>x.session.board))];
      let recoveredPresence=false;
      const accepted=await traceCost('board.visit.batch',cost=>services().db.runTransaction(async tx=>{
        recoveredPresence=false;cost.attempt();cost.read(2+boards.length);
        const [doc,row,...stations]=await tx.getAll(ref,round,...boards.map(b=>slot(id,b)));
        if(doc.get('active')!==index||!row.exists||row.get('finished'))return batch.map(()=>false);
        const r=(doc.get('plan') as Plan).rounds[index],results:Results=row.get('results');
        const list=matches(r,results,row.get('manual'));
        const claims:Claims=row.get('claims')||{};
        const updates:Record<string,unknown>={claims};
        let persisted=row.get('totalsV1')||{};
        const summaryKeys=[...new Set(batch.filter(({session,key,token,version,command})=>{
          const claim=claims[key],match=list.find(m=>m.key===key);
          return command.type==='finish'&&match&&!results[key]&&authorized(session,stations[boards.indexOf(session.board)],doc)&&claim?.board===session.board&&(claim.token||'legacy')===token&&(claim.version||0)===version&&tally(claim.game||newGame(),r,match).finished;
        }).map(v=>v.key))];
        cost.read(summaryKeys.length);const summaryLogs=summaryKeys.length?await tx.getAll(...summaryKeys.map(key=>ref.collection('games').doc(row.get('started')+'_'+key))):[];
        const lastResult={...row.get('lastResult')},lastRemaining={...row.get('lastRemaining')};
        const saved=new Set<number>();
        const now=Date.now();
        const ok=batch.map(({session,key,token,version,command})=>{
          const station=stations[boards.indexOf(session.board)];
          if(saved.has(session.board)||!authorized(session,station,doc))return false;
          const match=list.find(m=>m.key===key),claim=claims[key];
          if(!match||results[key]||claim?.board!==session.board||(claim.token||'legacy')!==token||(claim.version||0)!==version)return false;
          const game=claim.game||newGame();
          if(command.type==='exit'){
            if(!game.visits.length&&!game.legs.some(Boolean)){
              delete claims[key];
              cost.delete();tx.delete(ref.collection('games').doc(row.get('started')+'_'+key));
            }else{claim.paused=true;claim.version=version+1}
          }else if(command.type==='resume'){
            if(!claim.paused)return false;
            claim.paused=false;
            claim.version=version+1;
          }else if(claim.paused)return false;
          else if(command.type==='finish'){
            const score=tally(game,r,match);
            if(!score.finished)return false;
            const [a,b]=score.legs,[avgA,avgB]=score.averages;
            if(!validScore(r,match,{a,b,avgA,avgB}))return false;
            results[key]={a,b,avgA,avgB};
            const log=summaryLogs[summaryKeys.indexOf(key)];
            if(log?.exists){const total=summarizeMatch({legs:log.get('legs'),actions:log.get('actions')},r,match,results[key]);
              if(total){const next=storeBoundedMatchTotal(persisted,key,total,{...row.data(),...updates});if(next!==persisted){persisted=next;updates.totalsV1=persisted}}}
            lastResult[session.board]=key;
            lastRemaining[session.board]=score.left;
            Object.assign(updates,{results,lastResult,lastRemaining});
            delete claims[key];
          }else{
            try{claim.game=applyCommand(game,command,r,match)}catch{return false}
            claim.version=version+1;
          }
          if(command.type!=='exit'&&command.type!=='resume'){
            const log=ref.collection('games').doc(row.get('started')+'_'+key);
            const entry={...command,board:session.board,at:Date.now(),version:version+1};
            cost.write();tx.set(log,{started:row.get('started'),actions:{[token+'_'+version]:entry}},{merge:true});
          }
          saved.add(session.board);
          const seen=station.get('seen');
          if(seen<now-15000){recoveredPresence||=stationPresenceIdle(seen,now);cost.write();tx.update(station.ref,{seen:now})}
          return true;
        });
        if(saved.size){cost.write();tx.update(round,updates)}
        return ok;
      }));
      if(accepted.some(Boolean))await notifyLiveChange(accepted.some((ok,i)=>ok&&batch[i].command.type==='finish'),recoveredPresence);
      batch.forEach((item,i)=>item.resolve(accepted[i]));
    }catch(err){batch.forEach(item=>item.reject(err))}
  }
  queues.delete(id+'/'+index);
}

export async function record(id:string,index:number,key:string,token:string,version:number,command:Command){
  const session=await identity(id);
  if(!session||!await sameOrigin()||!Number.isInteger(index)||index<0||!command||JSON.stringify(command).length>200)return false;
  if(!/^[a-f0-9]{64}$/.test(id)||index<0||!Number.isSafeInteger(index))return false;
  const scope=id+'/'+index;
  return new Promise<boolean>((resolve,reject)=>{
    let queue=queues.get(scope);
    if(!queue){
      const pending:VisitRequest[]=[];
      queues.set(scope,pending);
      queue=pending;
      setTimeout(()=>void flushVisits(id,index,pending),12);
    }
    if(queue.length>=12){resolve(false);return}
    queue.push({session,key,token,version,command,resolve,reject});
  });
}

// Read-only review of the latest completed game on this exact authorized board.
// Only requested when opening stats; never included in heartbeat/polling.
export async function reviewFrames(id:string,index:number,gameId:string):Promise<StatsFrame[]|null>{return traceCost('board.review',async cost=>{
  if(!/^[a-f0-9]{64}$/.test(id)||!Number.isInteger(index)||index<0||index>99||!/^[a-f0-9]{20}-(?:\d+-\d+|[pk]\d+)$/.test(gameId)||!await sameOrigin())return null;
  const session=await identity(id);if(!session)return null;
  const ref=event(id),db=services().db;
  cost.read(3);const [doc,station,row]=await db.getAll(ref,slot(id,session.board),ref.collection('rounds').doc(String(index)));
  if(!doc.exists||doc.get('deleting')||!isScoringEvent(doc.get('participantType'))||!['Live','Round complete'].includes(doc.get('status'))||!doc.get('secret')?.salt||station.get('owner')!==session.owner||station.get('expires')<=Date.now()||station.get('salt')!==doc.get('secret')?.salt||!doc.get('boards')?.includes(session.board)||!row.exists)return null;
  const plan:Plan=doc.get('plan'),r=plan?.rounds[index],started=row.get('started');
  if(!r||!started)return null;const prefix=roundPrefix(id,index,started);if(!gameId.startsWith(prefix))return null;
  const key=gameId.slice(prefix.length),results:Results=row.get('results')||{},result=results[key];
  if(row.get('lastResult')?.[session.board]!==key||!result)return null;
  const m=matches(r,results,row.get('manual')||{}).find(v=>v.key===key&&v.a&&v.b);if(!m)return null;
  cost.read();const log=await ref.collection('games').doc(started+'_'+key).get();if(!log.exists)return null;
  try{const raw=log.get('legs') as Leg[]|undefined,actions=log.get('actions') as Record<string,Command&{at:number;version:number}>|undefined;if(!raw&&!actions)return null;
    const legs=raw??replayVisits(Object.values(actions||{}),r,m),final=fromVisits(legs,r,m).score;
    if(!final.finished||final.legs[0]!==result.a||final.legs[1]!==result.b)return null;return legs.map(l=>legFrame(l,r,m));
  }catch{return null}
})}
