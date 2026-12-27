import {isPublicFixture} from './public-visibility';
import {traceCost,type CostCounter} from './cost-trace';
import {stationPresenceIdle} from './live-change-policy';
import {createHash} from 'node:crypto';
import {services} from '@/lib/guardians';
import {isSinglesEvent,isScoringEvent,plannedLayout,publicSheet,matches,type Names,type Plan,type Results} from './fixtures';
import {newGame,routes,tally,liveFixtureScore,fromVisits,replayVisits,memberFor,validThrowOrder,type Game,type Leg,type Command} from './scoring';
import {legFrame,combineFrames,type StatsFrame} from './match-stats';
import {makeTeamDraftRounds,publicTeamSchedule,teamFixtureFromDoc,publicTeamLineupNames,type TeamFixtureDraft} from './team-fixtures';

function connected(station:FirebaseFirestore.DocumentSnapshot|undefined,salt:string,now:number){
  return !!station&&!!salt&&!stationPresenceIdle(station.get('seen'),now)&&station.get('expires')>now&&station.get('salt')===salt;
}

// Landing page needs only a presence flag, never the round or its players.
async function readConnectedBoard(){return traceCost('presence.rebuild',async cost=>{
  const docs=await services().db.collection('events').where('status','==','Live')
    .select('boards','secret.salt','participantType','publicHidden','deleting','status').get();
  cost.query(docs.docs.length);
  for(const doc of docs.docs){
    if(doc.get('publicHidden')===true||doc.get('deleting')||!isScoringEvent(doc.get('participantType'))||!doc.get('secret')?.salt)continue;
    const stations=await doc.ref.collection('stations').select('seen','expires','salt').get();
    cost.query(stations.docs.length);
    if(stations.docs.some(s=>doc.get('boards')?.includes(Number(s.id))&&connected(s,doc.get('secret.salt'),Date.now())))return true;
  }
  return false;
})}

export async function hasConnectedBoard(){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return readConnectedBoard();
  const {sharedLiveProjection}=await import('./live-projection');
  return sharedLiveProjection('presence',8000,readConnectedBoard);
}

// Player dashboard needs a boolean, not any score or participant document.
async function readPublicLiveFixture(){return traceCost('fixtures-presence.rebuild',async cost=>{
  const docs=await services().db.collection('events').where('status','==','Live').select('status','publicHidden','deleting').get();
  cost.query(docs.docs.length);
  return docs.docs.some(isPublicFixture);
})}
export async function hasPublicLiveFixture(){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return readPublicLiveFixture();
  const {sharedLiveProjection}=await import('./live-projection');
  return sharedLiveProjection('fixtures-presence',15000,readPublicLiveFixture);
}

// Share simultaneous reads, never retain station credentials or game commands.
const loading=new Map<boolean,Promise<Awaited<ReturnType<typeof readFeed>>>>();
export function boardFeed(includeHidden=false){
  let task=loading.get(includeHidden);
  if(!task){task=readFeed(includeHidden).finally(()=>loading.delete(includeHidden));loading.set(includeHidden,task)}
  return task;
}
export type PlayerNameParts={firstName:string;surname:string};
const playerLabels=new Map<string,{name:string;parts:PlayerNameParts;until:number}>();
export function roundPrefix(id:string,index:number,started:unknown){
  return createHash('sha256').update(id+'-'+index+'-'+started).digest('hex').slice(0,20)+'-';
}
async function fillNames(ids:string[],names:Names,parts?:Record<string,PlayerNameParts>,cost?:CostCounter){
  const db=services().db;
  const missing=ids.filter(id=>{
    const cached=playerLabels.get(id);
    if(!cached||cached.until<=Date.now())return true;
    names[id]=cached.name;
    if(parts)parts[id]=cached.parts;
    return false;
  });
  if(missing.length){
    cost?.read(missing.length);
    const players=await db.getAll(...missing.map(id=>db.doc('players/'+id)),{fieldMask:['firstName','surname']});
    for(const p of players){
      const label:PlayerNameParts=p.exists?{firstName:String(p.get('firstName')??'').trim(),surname:String(p.get('surname')??'').trim()}:{firstName:'Removed',surname:'player'};
      names[p.id]=[label.firstName,label.surname].filter(Boolean).join(' ');
      if(parts)parts[p.id]=label;
      if(playerLabels.size>=256)playerLabels.clear();
      playerLabels.set(p.id,{name:names[p.id],parts:label,until:Date.now()+60000});
    }
  }
}

async function projectRound(id:string,plan:Plan,row:FirebaseFirestore.DocumentSnapshot,cost?:CostCounter){
  const index=Number(row.id),r=plan.rounds[index];
  const names={...plan.guests};
  const ids=r.kind==='Round robin'?r.order:r.order.slice(0,r.count);
  await fillNames(ids.filter(id=>!names[id]),names,undefined,cost);
  const results:Results=row.get('results')||{},manual=row.get('manual')||{};
  const claims:Record<string,{board:number;game?:Game}>=row.get('finished')?{}:row.get('claims')||{};
  const live:Results={};
  for(const m of matches(r,results,manual)){
    const claim=claims[m.key];
    if(claim&&!results[m.key])live[m.key]=liveFixtureScore(claim.game||newGame(),r,m);
  }
  return {index,complete:!!row.get('finished'),roundId:roundPrefix(id,index,row.get('started')),
    ...publicSheet(r,names,results,manual,claims,live),lineups:plan.lineups?Object.fromEntries(ids.map((id,i)=>['s'+i,plan.lineups![id]]).filter(([,v])=>v)):undefined as Record<string,string[]>|undefined};
}
type PublicRound=Awaited<ReturnType<typeof projectRound>>;
const archives=new Map<string,{revision:number;until:number;rows:PublicRound[]}>();

function doublesRound(fixture:TeamFixtureDraft){
  const stages=makeTeamDraftRounds(fixture.format,fixture.rosters,fixture.groups,fixture.qualifiers,fixture.third,fixture.rules);
  return {stages,first:stages[0],roundId:roundPrefix(fixture.id,0,fixture.scheduleStartedAt??fixture.revision)};
}
async function readPublicRound(id:string){return traceCost('round.rebuild',async cost=>{
  const ref=services().db.doc('events/'+id);
  cost.read();const doc=await ref.get();
  if(!doc.exists||!isPublicFixture(doc))return null;
  if(!isSinglesEvent(doc.get('participantType'))&&!doc.get('plan')?.lineups){
    const fixture=publicTeamSchedule(doc);
    if(!fixture)return null;
    const {stages,first,roundId}=doublesRound(fixture);
    if(!first)return null;
    // No member IDs, roster IDs, credentials or scoring records leave the server.
    const sheet=publicSheet(first.r,first.names,{},{},{});
    return {name:fixture.name,revision:fixture.revision,active:fixture.active===0?roundId:undefined,scheduleOnly:true,participantType:fixture.participantType,
      stages:stages.map((stage,index)=>({index,kind:stage.r.kind,layout:index===0?undefined:plannedLayout(stage.r)})),
      rounds:[{index:0,complete:false,roundId,...sheet,lineups:publicTeamLineupNames(fixture.rosters,first.r)}]};
  }
  if(doc.get('status')==='Draft'){
    const plan=doc.get('plan') as Plan|undefined;
    if(!plan?.rounds.length)return null;
    const r=plan.rounds[0],names={...plan.guests};
    const ids=r.kind==='Round robin'?r.order:r.order.slice(0,r.count);
    await fillNames(ids.filter(id=>!names[id]&&!r.vacant?.includes(r.order.indexOf(id))),names,undefined,cost);
    for(const i of r.vacant||[])names[r.order[i]]='To be decided';
    return {name:plan.name,revision:Number(doc.get('revision')||0),active:undefined,scheduleOnly:true,participantType:'Singles',stages:plan.rounds.map((round,index)=>({index,kind:round.kind,layout:index?plannedLayout(round):undefined})),rounds:[{index:0,complete:false,roundId:roundPrefix(id,0,'draft'),...publicSheet(r,names,{},{},{}),lineups:undefined as Record<string,string[]>|undefined}]};
  }
  if(!['Live','Round complete'].includes(doc.get('status')))return null;
  const index=Number(doc.get('active')),revision=Number(doc.get('revision')),plan:Plan=doc.get('plan');
  const rounds=ref.collection('rounds');
  const cached=archives.get(id);
  let history:PublicRound[],active:PublicRound|undefined;
  if(cached&&cached.revision===revision&&cached.until>Date.now()){
    history=cached.rows;
    if(index>=0&&plan.rounds[index]){
      cost.read();const row=await rounds.doc(String(index)).get();
      if(row.exists&&!row.get('finished'))active=await projectRound(id,plan,row,cost);
    }
  }else{
    const rows=await rounds.select('started','finished','claims','results','manual').get();
    cost.query(rows.docs.length);
    history=[];
    for(const row of rows.docs){
      if(!plan.rounds[Number(row.id)]||!row.get('started'))continue;
      if(row.get('finished'))history.push(await projectRound(id,plan,row,cost));
      else if(Number(row.id)===index)active=await projectRound(id,plan,row,cost);
    }
    if(archives.size>=32)archives.delete(archives.keys().next().value!);
    archives.set(id,{revision,until:Date.now()+60000,rows:history});
  }
  const sheets=active?[...history,active]:history.slice();
  const stages=plan.rounds.map((r,index)=>({index,kind:r.kind,layout:sheets.some(v=>v.index===index)?undefined:plannedLayout(r)}));
  return {name:plan.name,revision,active:active?.roundId,scheduleOnly:false,participantType:plan.lineups?'Doubles':'Singles',stages,rounds:sheets.sort((a,b)=>a.index-b.index)};
})}
export async function publicRound(id:string){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return readPublicRound(id);
  const {sharedLiveProjection}=await import('./live-projection');
  return sharedLiveProjection('round:'+id,5000,()=>readPublicRound(id));
}
export type PublicEvent=NonNullable<Awaited<ReturnType<typeof publicRound>>>;

async function readFeed(includeHidden:boolean){return traceCost(includeHidden?'admin-boards.rebuild':'watch.rebuild',async cost=>{
  const db=services().db;
  const events=await db.collection('events').where('status','==','Live').select('plan','active','start','secret.salt','revision','participantType','name','status','published','publicHidden','teamDraft','scheduleStartedAt','deleting').get();
  cost.query(events.docs.length);
  const feed=await Promise.all(events.docs.map(async doc=>{
    if(doc.get('deleting')||!includeHidden&&doc.get('publicHidden')===true)return null;
    if(!isSinglesEvent(doc.get('participantType'))&&!doc.get('plan')?.lineups){
      const fixture=includeHidden?teamFixtureFromDoc(doc):publicTeamSchedule(doc);
      if(!fixture||fixture.active!==0)return null;
      const {first,roundId}=doublesRound(fixture);
      if(!first)return null;
      const waiting=matches(first.r).filter(m=>m.a&&m.b);
      const upcoming=waiting.slice().sort((a,b)=>a.number-b.number).slice(0,3).map(m=>({label:m.label,number:m.number,players:[first.names[m.a],first.names[m.b]]}));
      return {id:doc.id,name:fixture.name,roundId,start:fixture.start,scheduleOnly:true,remaining:waiting.length,upcoming,boards:[]};
    }
    const plan:Plan=doc.get('plan'),index=doc.get('active');
    const r=plan.rounds[index];
    cost.read();const [round,stations]=await Promise.all([
      doc.ref.collection('rounds').doc(String(index)).get(),
      doc.ref.collection('stations').select('seen','expires','salt').get()
    ]);cost.query(stations.docs.length);
    const claims:Record<string,{board:number;paused?:boolean;game?:Game}>=round.get('claims')||{};
    const manual=round.get('manual')||{},results=round.get('results')||{};
    const last=round.get('lastResult')||{};
    const prefix=roundPrefix(doc.id,index,round.get("started"));
    const list=matches(r,results,manual);
    const names:Names={...plan.guests};
    const active=list.filter(m=>claims[m.key]?.board);
    const occupied=new Set(active.flatMap(m=>[m.a,m.b]));
    const waiting=list.filter(m=>m.a&&m.b&&!results[m.key]&&!claims[m.key]?.board);
    const queued=waiting.filter(m=>!occupied.has(m.a)&&!occupied.has(m.b))
      .sort((a,b)=>a.number-b.number).slice(0,3);
    const recent=list.filter(m=>Object.values(last).includes(m.key)&&results[m.key]);
    const ids=[...new Set([...active,...recent,...queued].flatMap(m=>[m.a,m.b]).filter(id=>id&&!names[id]))];
    const nameParts:Record<string,PlayerNameParts>={};
    await fillNames(ids,names,nameParts,cost);
    // Guests have a free-form display name; registered players retain the stored surname.
    const partsFor=(id:string)=>nameParts[id]??null;
    const upcoming=queued.map(m=>({label:m.label,number:m.number,players:[names[m.a],names[m.b]]}));
    const boards=plan.boards.map(board=>{
      const station=stations.docs.find(d=>d.id===String(board));
      const online=connected(station,doc.get('secret')?.salt,Date.now());
      const match=active.find(m=>claims[m.key].board===board);
      const game=match&&(claims[match.key].game||newGame());
      const score=match&&game?tally(game,r,match):null;
      const final=results[last[board]];
      const previous=list.find(m=>m.key===last[board]);
      const lastGame=final&&previous?{...(plan.lineups?{members:[plan.lineups[previous.a],plan.lineups[previous.b]]}:{}),players:[names[previous.a],names[previous.b]],playerNames:[partsFor(previous.a),partsFor(previous.b)],id:prefix+last[board],roundIndex:index,historyKey:String(doc.get('revision')??0),legs:[final.a,final.b],left:round.get('lastRemaining')?.[board] as number[]|undefined}:null;
      const detail=match&&game&&score?{
        paused:!!claims[match.key].paused,roundId:prefix,roundIndex:index,id:prefix+match.key,currentLeg:game.legs[0]+game.legs[1]+1,historyKey:[doc.get('revision'),...game.legs,...game.points,...game.darts,game.starter].join('-'),game:r.game,best:score.rule.best,limit:score.rule.legs,
        turn:score.winner<0&&(!r.doubles||validThrowOrder(game.order))?(game.starter+score.rows.length)%2:-1,
        ...(r.doubles?{thrower:memberFor(game,score.rows.length)??null,nextThrower:memberFor(game,score.rows.length+1)??null}:{}),
        averages:score.averages,rows:score.rows,checkout:game.checkout,
        finish:score.left.map(left=>Object.values(routes(left,r.doubleIn&&left===r.game))[0]?.join('  ·  ')||''),
        finished:score.finished
      }:null;
      return {board,online,detail,lastGame,...(match&&plan.lineups?{members:[plan.lineups[match.a],plan.lineups[match.b]]}:{}),players:match?[names[match.a],names[match.b]]:[],playerNames:match?[partsFor(match.a),partsFor(match.b)]:[],
        left:score?.left||[r.game,r.game],legs:score?.legs||[0,0]};
    });
    return {id:doc.id,name:plan.name,roundId:prefix,start:String(doc.get('start')),scheduleOnly:false,remaining:waiting.length,upcoming,boards};
  }));
  return feed.filter(e=>e!==null);
})}

async function readSpectatorFeed(){
  return (await boardFeed()).map(event=>({
    id:event.id,name:event.name,roundId:event.roundId,start:event.start,scheduleOnly:event.scheduleOnly,upcoming:event.upcoming,remaining:event.remaining,
    boards:event.boards.map(({board,online,players,playerNames,left,legs,detail,lastGame,members})=>({
      board,online,players,playerNames,left,legs,detail,lastGame,members
    }))
  }));
}

export async function spectatorFeed(){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return readSpectatorFeed();
  const {sharedLiveProjection}=await import('./live-projection');
  return sharedLiveProjection('watch',8000,readSpectatorFeed);
}
export type Feed=Awaited<ReturnType<typeof spectatorFeed>>;

// A spectator history request is scoped to one public event, one round and one match.
// No visit-log reads in the regular live feed or bracket polling.
export async function publicMatchHistory(id:string,index:number,gameId:string){
  if(!/^[a-f0-9]{64}$/.test(id)||!Number.isInteger(index)||index<0||index>99||!/^([a-f0-9]{20})-(\d+-\d+|[pk]\d+)$/.test(gameId))return null;
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return readPublicMatchHistory(id,index,gameId);
  const {sharedLiveProjection}=await import('./live-projection');
  // Use the same short, version-checked private cache as the public bracket.
  // A hide/delete or score change invalidates the entry; no stale fallback.
  return sharedLiveProjection('match-history:'+id+':'+index+':'+gameId,5000,()=>readPublicMatchHistory(id,index,gameId));
}
async function readPublicMatchHistory(id:string,index:number,gameId:string){return traceCost('match-history.rebuild',async cost=>{
  const ref=services().db.doc('events/'+id);
  cost.read();const doc=await ref.get();
  if(!doc.exists||!isScoringEvent(doc.get('participantType'))||!doc.get('plan')||!isPublicFixture(doc)||!['Live','Round complete'].includes(doc.get('status')))return null;
  cost.read();const row=await ref.collection('rounds').doc(String(index)).get();
  if(!row.exists)return null;
  const plan:Plan=doc.get('plan'),r=plan.rounds[index],started=row.get('started');
  if(!r||!started)return null;
  const prefix=roundPrefix(id,index,started);
  if(!gameId.startsWith(prefix))return null;
  const key=gameId.slice(prefix.length),results:Results=row.get('results')||{},manual=row.get('manual')||{};
  const m=matches(r,results,manual).find(m=>m.key===key&&m.a&&m.b);
  const result=results[key],claim=row.get('claims')?.[key] as {board:number;game?:Game}|undefined;
  if(!m||(!result&&(doc.get('active')!==index||row.get('finished')||!claim?.board)))return null;
  const names:Names={...plan.guests},parts:Record<string,PlayerNameParts>={};
  await fillNames([m.a,m.b].filter(v=>!names[v]),names,parts,cost);
  const game=claim?.game||newGame(),prior=game.legs[0]+game.legs[1],completed=!!result;
  const header={...(plan.lineups?{members:[plan.lineups[m.a],plan.lineups[m.b]]}:{}),players:[names[m.a],names[m.b]],playerNames:[parts[m.a]??null,parts[m.b]??null],completed,prior,
    legs:result?[result.a,result.b]:tally(game,r,m).legs,averages:result?[result.avgA??null,result.avgB??null]:null};
  if(!completed&&!prior)return {...header,frames:[] as StatsFrame[]};
  cost.read();const log=await ref.collection('games').doc(started+'_'+key).get();
  if(!log.exists)return {...header,frames:null};
  try{
    const raw=log.get('legs') as Leg[]|undefined;
    const actions=log.get('actions') as Record<string,Command&{at:number;version:number}>|undefined;
    if(!raw&&!actions)return {...header,frames:null};
    const legs=raw??replayVisits(Object.values(actions||{}),r,m);
    if(completed){
      const {score}=fromVisits(legs,r,m);
      if(!score.finished||score.legs[0]!==result.a||score.legs[1]!==result.b)return {...header,frames:null};
      return {...header,frames:legs.map(l=>legFrame(l,r,m))};
    }
    const frames=legs.slice(0,prior).map(l=>legFrame(l,r,m)),total=combineFrames(frames);
    if(frames.length!==prior||!total||total.points.some((v,i)=>v!==game.points[i])||total.darts.some((v,i)=>v!==game.darts[i]))return {...header,frames:null};
    return {...header,frames};
  }catch{return {...header,frames:null}}
})}
export type PublicMatchHistory=NonNullable<Awaited<ReturnType<typeof publicMatchHistory>>>;
