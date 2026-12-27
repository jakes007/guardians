'use server';
import {afterLiveMutation} from '@/lib/live-change';
import {traceCost} from '@/lib/cost-trace';
import {isPublicFixture,visibilityFields} from '@/lib/public-visibility';
import {deleteFixtureData} from '@/lib/delete-fixture';
import {isSinglesEvent,teamFixtureFromDoc} from '@/lib/team-fixtures';
import {validGuestNames} from '@/lib/event-guests';
import {syncGuestRegistry} from '@/lib/guest-registry';
import {isDeepStrictEqual} from 'node:util';
import {randomBytes,scryptSync} from 'node:crypto';
import {newGame,tally,applyCommand,fromVisits,replayVisits,type Leg,type Game} from '@/lib/scoring';
import {boardFeed} from '@/lib/live-boards';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,sameOrigin,encrypt,decrypt,digest} from '@/lib/admin-security';
import {isScoringEvent,emptyDraw,rankedDraw,sourceRound,preservePairs,makeRound,matches,validPlan,validScore,correctedResults,type Round,type Plan,type Results,type Names,type Result} from '@/lib/fixtures';

function event(id:string){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid event');
  return services().db.doc('events/'+id);
}
type State={results:Results;manual:Record<string,string>;claims:Record<string,{board:number;game?:Game;version?:number;token?:string}>};
function state(d:FirebaseFirestore.DocumentSnapshot):State{
  return {results:d.get('results')||{},manual:d.get('manual')||{},claims:d.get('claims')||{}};
}
function hash(value:string,salt:string){return scryptSync(value,salt,32,{N:16384}).toString('hex')}
async function readPlayerNames(){
  const players=await services().db.collection('players').select('firstName','surname').get();
  const names:Names={};
  for(const p of players.docs)names[p.id]=p.get('firstName')+' '+p.get('surname');
  return names;
}
export async function editorNames(){
  await requireAdmin();
  return readPlayerNames();
}
export async function loadEditor(id:string){
  await requireAdmin();
  const ref=event(id),doc=await ref.get();
  if(!doc.exists||!isScoringEvent(doc.get('participantType'))||doc.get('participantType')==='Doubles'&&!doc.get('plan'))return null;
  return projectSinglesEditor(ref,doc);
}
export async function loadFixturePage(id:string){
  await requireAdmin();
  const ref=event(id),doc=await ref.get();
  if(!doc.exists)return null;
  if(doc.get('participantType')==='Doubles'&&doc.get('plan')?.lineups)return {kind:'doubles' as const,data:await projectSinglesEditor(ref,doc)};
  if(!isSinglesEvent(doc.get('participantType'))){const draft=teamFixtureFromDoc(doc);return draft?{kind:'team' as const,draft}:null}
  return {kind:'singles' as const,data:await projectSinglesEditor(ref,doc)};
}
async function projectSinglesEditor(ref:FirebaseFirestore.DocumentReference,doc:FirebaseFirestore.DocumentSnapshot){
  const ids:string[]=doc.get('ids')||[];
  const names:Names=doc.get('participantType')==='Doubles'?doc.get('plan').guests:await readPlayerNames();
  const format=doc.get('format')||'';
  const rounds=[makeRound(ids)];
  if(format==='Knockout'||format==='Single elimination'||format==='Double elimination')rounds.pop();
  if(format!=='Round robin')rounds.push(emptyDraw(ids,format==='Double elimination'?'Double elimination':'Knockout'));
  const plan:Plan=doc.get('plan')||{name:doc.get('name'),details:'',boards:doc.get('boards')||[1,2,3],guests:{},excluded:[],season:[],rounds};
  const history=await ref.collection('rounds').get();
  const stations=doc.get('active')>=0?await ref.collection('stations').get():null;
  const connected=stations?.docs.filter(d=>d.get('seen')>Date.now()-45000&&d.get('expires')>Date.now()&&
    d.get('salt')===doc.get('secret')?.salt).map(d=>Number(d.id))||[];
  return {plan,names,ids,connected,publicVisible:isPublicFixture(doc),revision:Number(doc.get('revision')||0),active:Number(doc.get('active')??-1),locked:!!doc.get('secret'),recoverable:!!doc.get('secret')?.sealed,
    history:Object.fromEntries(history.docs.map(d=>[d.id,state(d)])) as Record<string,State>};
}
// Refresh just the live sheet. A plan revision or round change requires a full snapshot.
export async function editorPulse(id:string,revision:number,index:number){return traceCost('admin.editor-pulse',async cost=>{
  await requireAdmin();
  const ref=event(id);
  cost.read();const doc=await ref.get();
  if(!doc.exists||!isScoringEvent(doc.get('participantType'))||doc.get('participantType')==='Doubles'&&!doc.get('plan'))return null;
  if(doc.get('revision')!==revision||doc.get('active')!==index||index<0)return {reload:true as const};
  cost.read();const [row,stations]=await Promise.all([
    ref.collection('rounds').doc(String(index)).get(),
    ref.collection('stations').select('seen','expires','salt').get()
  ]);cost.query(stations.docs.length);
  if(!row.exists||row.get('finished'))return {reload:true as const};
  const connected=stations.docs.filter(d=>d.get('seen')>Date.now()-45000&&d.get('expires')>Date.now()&&
    d.get('salt')===doc.get('secret')?.salt).map(d=>Number(d.id));
  return {reload:false as const,sheet:state(row),connected,publicVisible:isPublicFixture(doc)};
})}

export async function saveEditor(id:string,revision:number,plan:Plan,ids:string[],password:string,start:number){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('plan:'+admin.uid,100)||typeof password!=='string'||password.length>128||
    (password.length>0&&password.length<6)||!Number.isInteger(start)||start< -1||start>=plan.rounds.length||
    !Array.isArray(ids)||ids.some(v=>!/^[-a-f0-9]{36}$/.test(v))||JSON.stringify(plan).length>150000||!validGuestNames(plan.guests)||!validPlan(plan,ids))return 'Check the rounds, player counts, settings and password (6 to 128 characters).';
  const ref=event(id),db=services().db,salt=randomBytes(16).toString('hex');
  const secret=password?{salt,hash:hash(password,salt),sealed:encrypt(id+':'+password)}:null;
  return afterLiveMutation(db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists||(doc.get('revision')||0)!==revision)return 'This event changed. Reload before saving.';
    if(!isSinglesEvent(doc.get('participantType')))return 'Doubles and team scoring is not available yet.';
    const active=doc.get('active')??-1;
    if(doc.get('deleting')||active!==-1&&start!==-1)return 'The event is busy.';
    for(const r of plan.rounds)delete r.pairings;
    const history=await tx.get(ref.collection('rounds'));
    const prior:Plan=doc.get('plan');
    for(const d of history.docs){
      const index=Number(d.id);
      const before=prior.rounds[index],after=plan.rounds[index];
      if(index===start||!after)return 'Keep played rounds in their current positions.';
      if(before.pairings)after.pairings=before.pairings;
      if(index!==active){
        if(!isDeepStrictEqual(before,after))return 'Use Edit round to change a completed round.';
        continue;
      }
      const sheet=state(d);
      if(before.kind==='Round robin'&&after.kind==='Round robin')plan.rounds[index]=preservePairs(before,after,sheet.results);
      const updated=plan.rounds[index];
      const issue=checkSchedule(before,updated,sheet,plan.boards);
      if(issue)return issue;
    }
    for(const [j,draw] of plan.rounds.entries()){
      if(history.docs.some(d=>Number(d.id)===j))continue;
      const source=sourceRound(plan.rounds,j);
      const previous=history.docs.find(d=>Number(d.id)===source);
      if(source>=0&&!previous&&draw.placement!=='Rank bands'&&draw.vacant?.length!==draw.order.length){
        draw.vacant=draw.order.map((_,n)=>n);
      }
      if(source>=0&&draw.placement==='Rank bands'){
        draw.order=plan.rounds[source].order.slice();
        if(draw.count>draw.order.length)return 'Reduce the knockout size to fit the round robin.';
      }
      if(j!==start)continue;
      if(source>=0&&!previous?.get('finished'))return 'Complete the round robin before starting the knockout.';
      if(source>=0&&draw.placement==='Rank bands'){
        const ranked=rankedDraw(plan.rounds[source],previous!.get('results')||{},draw.order);
        if(ranked.length<draw.count)return 'Reduce the knockout size to the number of eligible players.';
        draw.order=[...ranked,...draw.order.filter(id=>!ranked.includes(id))];
        delete draw.vacant;
      }
      if(draw.vacant?.some(n=>n<(draw.kind==='Round robin'?draw.order.length:draw.count)))return 'Fill every open position before starting.';
      delete draw.vacant;
    }
    if(ids.length&&(await tx.getAll(...ids.map(v=>db.doc('players/'+v)))).some(p=>!p.exists))return 'Remove missing players before saving.';
    if(start>=0&&!secret&&!doc.get('secret'))return 'Set an event password to open board access.';
    if(!await syncGuestRegistry(tx,db,plan.guests,doc.get('guestRegistrySynced')?prior?.guests:{}))return 'A guest record changed. Refresh the guest register and select the guest again.';
    if(start>=0){
      tx.create(ref.collection('rounds').doc(String(start)),{started:Date.now(),results:{},claims:{},manual:{}});
    }
    tx.update(ref,{...(start>=0?{published:doc.get('publicHidden')!==true}:{}),name:plan.name,ids,plan,guestRegistrySynced:true,boards:plan.boards,format:plan.rounds.map(r=>r.kind).join(' | '),
      status:active>=0||start>=0?'Live':history.empty?'Draft':'Round complete',active:active>=0?active:start,revision:revision+1,updatedBy:admin.uid,...(secret?{secret}:{})});
    return '';
  }), v=>v==='');
}
export async function finishRound(id:string,index:number){
  await requireAdmin();
  if(!await sameOrigin())return false;
  const ref=event(id);
  return afterLiveMutation(services().db.runTransaction(async tx=>{
    const d=await tx.get(ref);
    if(!isScoringEvent(d.get('participantType'))||!d.get('plan')||d.get('active')!==index||index<0)return false;
    const row=ref.collection('rounds').doc(String(index)),s=state(await tx.get(row));
    const r=(d.get('plan') as Plan).rounds[index];
    if(matches(r,s.results,s.manual).some(m=>!s.results[m.key]||(r.kind!=='Round robin'&&!r.auto&&!s.manual[m.key])))return false;
    tx.update(row,{finished:Date.now()});
    tx.update(ref,{active:-1,status:'Round complete',revision:d.get('revision')+1});
    return true;
  }), v=>v===true);
}
export async function changeMatch(id:string,index:number,key:string,action:'release'|'result'|'advance',revision:number,score?:Result){
  await requireAdmin();
  if(!await sameOrigin()||!Number.isInteger(index)||index<0)return false;
  const ref=event(id);
  return afterLiveMutation(services().db.runTransaction(async tx=>{
    const d=await tx.get(ref);
    if(!isScoringEvent(d.get('participantType'))||!d.get('plan')||d.get('active')!==index||d.get('revision')!==revision)return false;
    const row=ref.collection('rounds').doc(String(index)),snapshot=await tx.get(row),s=state(snapshot);
    const r=(d.get('plan') as Plan).rounds[index],m=matches(r,s.results,s.manual).find(v=>v.key===key);
    if(!m?.a||!m.b)return false;
    const claim=s.claims[key],result=s.results[key];
    if(action==='advance'&&result&&!r.auto){
      s.manual[key]=result.a>result.b?m.a:m.b;
    }else if(result)return false;
    else if(action==='release'&&claim&&!claim.game?.visits.length&&!claim.game?.legs.some(Boolean)){
      delete s.claims[key];
      tx.delete(ref.collection('games').doc(snapshot.get('started')+'_'+key));
    }
    else if(action==='result'&&score&&!claim&&validScore(r,m,score))s.results[key]=score;
    else return false;
    tx.update(row,{...s});return true;
  }), v=>v===true);
}

export async function reviseCompleted(id:string,revision:number,index:number,change:'delete'|{round:Round;results:Results}){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('plan:'+admin.uid,100)||!Number.isInteger(index)||index<0)
    return 'Unable to change this round.';
  const ref=event(id),rows=ref.collection('rounds');
  return afterLiveMutation(services().db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists||doc.get('revision')!==revision||!isSinglesEvent(doc.get('participantType')))return 'This event changed. Reload before editing.';
    if(doc.get('deleting')||doc.get('active')>=0)return 'Finish the live round first.';
    const plan:Plan=structuredClone(doc.get('plan')),original=plan.rounds[index];
    const row=await tx.get(rows.doc(String(index)));
    if(!original||!row.exists||!row.get('finished'))return 'Select a completed round.';
    const meta={revision:revision+1,updatedBy:admin.uid};
    if(change==='delete'){
      // History can have gaps where a later round was played before an earlier draft.
      const history=await tx.get(rows);
      // Include legacy logs which only carry the round timestamp in their ID.
      const logs=await tx.get(ref.collection('games').select('started'));
      const started=row.get('started');
      const games=logs.docs.filter(log=>started!=null&&(log.get('started')===started||log.id.startsWith(String(started)+'_')));
      for(const game of games)tx.delete(game.ref);
      const saved=new Map(history.docs.map(d=>[Number(d.id),d]));
      for(let j=index;j<plan.rounds.length;j++){
        const next=saved.get(j+1),dest=rows.doc(String(j));
        if(next)tx.set(dest,next.data());
        else if(saved.has(j))tx.delete(dest);
      }
      plan.rounds.splice(index,1);
      if(!plan.rounds.length)plan.rounds.push(makeRound(original.order));
      tx.update(ref,{...meta,plan,format:plan.rounds.map(r=>r.kind).join(' | '),status:saved.size===1?'Draft':'Round complete'});
    }else{
      const {round,results}=change;
      if(!round||!results||Array.isArray(results)||typeof results!=='object')return 'Check the round and results.';
      if(!isDeepStrictEqual(round.pairings,original.pairings))return 'Check the original match order.';
      plan.rounds[index]=round;
      if(JSON.stringify(plan).length>150000||!validPlan(plan,doc.get('ids'))||
        (['order','kind','groups','count','placement','third','auto'] as const).some(k=>!isDeepStrictEqual(round[k],original[k])))
        return 'Check the settings. Completed pairings cannot be changed.';
      const checked=correctedResults(round,state(row).results,results);
      if(checked.error)return checked.error;
      tx.update(row.ref,{results,manual:checked.manual,totalsV1:{}});
      tx.update(ref,{...meta,plan});
    }
    return '';
  }), v=>v==='');
}

export async function liveBoards(){
  await requireAdmin();
  const read=async()=>(await boardFeed(true)).map(event=>({...event,boards:event.boards.map(
    ({board,online,players,left,legs,detail})=>({board,online,players,left,legs,paused:!!detail?.paused})
  )}));
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return read();
  const {sharedLiveProjection}=await import('@/lib/live-projection');
  return sharedLiveProjection('admin-boards',8000,read);
}

function checkSchedule(before:Round,after:Round,s:State,boards:number[]){
  const next=matches(after,s.results,s.manual);
  for(const old of matches(before,s.results,s.manual)){
    const claim=s.claims[old.key],result=s.results[old.key];
    if(!claim&&!result)continue;
    const m=next.find(v=>v.key===old.key);
    if(!m||m.a!==old.a||m.b!==old.b)return 'Keep opponents with saved scores together. Disable the player or reset their matches first.';
    if(claim?.board&&!boards.includes(claim.board))return 'Unlock Board '+claim.board+' before removing it.';
    if(result&&!validScore(after,m,result))return 'These leg settings conflict with a saved result.';
    if(before.game!==after.game||before.doubleIn!==after.doubleIn)return 'Reset recorded matches before changing the starting score or double in.';
    if(claim?.game){
      try{
        const score=tally(claim.game,after,m);
        if(score.finished&&score.winner<0)return 'Finish or reset this game before reducing the leg limit.';
      }catch{return 'The new rules conflict with a game in progress.'}
    }
  }
  return '';
}

export async function showPassword(id:string){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('reveal:'+admin.uid,30))return '';
  const sealed=(await event(id).get()).get('secret')?.sealed;
  if(!sealed)return '';
  const raw=decrypt(sealed);
  return raw.startsWith(id+':')?raw.slice(id.length+1):'';
}

export async function removeFixture(id:string,revision:number){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('remove:'+admin.uid,30))return false;
  const ref=event(id),db=services().db;
  try{
    return await afterLiveMutation(deleteFixtureData(db,ref,revision),v=>v===true);
  }catch(error){
    const code=(error as {code?:number})?.code;
    console.error('Fixture deletion failed',code);
    return code===7?'denied':'unavailable';
  }
}

type MatchChange=
  |{type:'unlock'|'reset'|'swap'}
  |{type:'result';score:Result}
  |{type:'visits';legs:Leg[]};

export async function matchVisits(id:string,index:number,key:string){
  await requireAdmin();
  if(!Number.isInteger(index)||!/^([0-9]+-[0-9]+|[pk][0-9]+)$/.test(key))return [];
  const ref=event(id),doc=await ref.get();
  if(!doc.exists||!isScoringEvent(doc.get('participantType'))||!doc.get('plan'))return [];
  const row=await ref.collection('rounds').doc(String(index)).get();
  const r:Round=doc.get('plan').rounds[index],s=state(row);
  const match=matches(r,s.results,s.manual).find(m=>m.key===key);
  if(!match||!s.results[key])return [];
  const log=await ref.collection('games').doc(row.get('started')+'_'+key).get();
  if(log.get('legs'))return log.get('legs') as Leg[];
  if(!log.get('actions'))return [];
  return replayVisits(Object.values(log.get('actions')),r,match);
}

export async function manageMatch(id:string,index:number,key:string,revision:number,change:MatchChange,expected:string){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!Number.isInteger(index)||index<0||!change||JSON.stringify(change).length>500000)return 'Invalid match change.';
  const ref=event(id);
  return afterLiveMutation(services().db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists||doc.get('deleting')||doc.get('revision')!==revision||!isScoringEvent(doc.get('participantType'))||!doc.get('plan'))return 'Reload this fixture before making changes.';
    const round:Round=doc.get('plan').rounds[index],row=await tx.get(ref.collection('rounds').doc(String(index)));
    if(!round||!row.exists)return 'Round unavailable.';
    if(round.doubles&&change.type==='swap')return 'Doubles throwing order is fixed. Edit visits instead.';
    if(round.doubles&&['reset','result','visits'].includes(change.type)&&(doc.get('plan') as Plan).rounds.length>index+1){
      const later=await tx.get(ref.collection('rounds').doc(String(index+1)));
      if(later.exists)return 'The next round already started. Preserve its qualified pairs.';
    }
    const s=state(row),list=matches(round,s.results,s.manual),m=list.find(m=>m.key===key);
    if(!m?.a||!m.b)return 'Match unavailable.';
    const claim=s.claims[key],old=s.results[key];
    if(claim?claim.token+':'+claim.version!==expected:!isDeepStrictEqual(old||null,JSON.parse(expected)))return 'This match changed. Reopen it before editing.';
    const log=ref.collection('games').doc(row.get('started')+'_'+key);
    const last={...row.get('lastResult')},left={...row.get('lastRemaining')};
    const board=Object.keys(last).find(b=>last[b]===key);
    const meta:Record<string,unknown>={revision:revision+1,updatedBy:admin.uid};
    if(change.type==='unlock'&&claim){
      if(claim.game&&(claim.game.visits.length||claim.game.legs.some(Boolean))){
        s.claims[key]={...claim,board:0,token:randomBytes(16).toString('hex')};
      }else {delete s.claims[key];tx.delete(log)}
    }else if(change.type==='swap'&&claim){
      claim.game=applyCommand(claim.game||newGame(),{type:'swap'},round,m);
      claim.version=(claim.version||0)+1;
      tx.set(log,{started:row.get('started'),actions:{[randomBytes(16).toString('hex')]:{
        type:'swap',version:claim.version,at:Date.now(),board:claim.board
      }}},{merge:true});
    }else if(change.type==='reset'&&(claim||old)){
      if(row.get('finished')){
        if(doc.get('active')>=0)return 'Finish the current round before reopening this round.';
        Object.assign(meta,{active:index,status:'Live'});
        tx.update(row.ref,{finished:null});
      }
      delete s.results[key];delete s.manual[key];delete s.claims[key];
      if(board){delete last[board];delete left[board]}
      tx.delete(log);
    }else if(old&&change.type==='swap'){
      s.results[key]={a:old.b,b:old.a,...(old.avgB!=null?{avgA:old.avgB}:{}),...(old.avgA!=null?{avgB:old.avgA}:{})};
      if(board&&left[board])left[board]=left[board].slice().reverse();
      const history=await tx.get(log);
      if(history.exists){
        const legs:Leg[]=history.get('legs')||replayVisits(Object.values(history.get('actions')||{}),round,m);
        tx.set(log,{started:row.get('started'),legs:legs.map(l=>({...l,starter:1-l.starter}))});
      }
    }else if(old&&change.type==='visits'){
      try{
        const legs=change.legs.map(({starter,visits,checkout,order})=>({starter,visits,checkout,...(round.doubles&&order?{order}:{})}));
        if(round.doubles){const saved=await tx.get(log),original:Leg[]=saved.get('legs')||replayVisits(Object.values(saved.get('actions')||{}),round,m);if(legs.length!==original.length||legs.some((l,i)=>l.starter!==original[i].starter||!isDeepStrictEqual(l.order,original[i].order)))return 'The original doubles throwing order must remain unchanged.';}
        const {score}=fromVisits(legs,round,m);
        if(!score.finished)return 'Complete the match before saving.';
        s.results[key]={a:score.legs[0],b:score.legs[1],avgA:score.averages[0],avgB:score.averages[1]};
        if(board)left[board]=score.left;
        tx.set(log,{started:row.get('started'),legs});
      }catch{return 'Check visit totals, checkout darts and leg order.'}
    }else if(old&&change.type==='result'){
      s.results[key]=change.score;
    }else return 'This game has changed.';
    if(s.results[key]){
      if(!validScore(round,m,s.results[key]))throw Error('Invalid score');
      if(s.manual[key])s.manual[key]=s.results[key].a>s.results[key].b?m.a:m.b;
    }
    const after=matches(round,s.results,s.manual);
    if(list.some(oldMatch=>{
      if(!s.claims[oldMatch.key]&&!s.results[oldMatch.key])return false;
      const next=after.find(v=>v.key===oldMatch.key);
      return !next||next.a!==oldMatch.a||next.b!==oldMatch.b;
    }))throw Error('Dependent match');
    const totalsV1={...row.get('totalsV1')};delete totalsV1[key];
    tx.update(row.ref,{...s,lastResult:last,lastRemaining:left,totalsV1});
    tx.update(ref,meta);
    return '';
  }), v=>v==='');
}

export async function publishFixture(id:string,published:boolean){
  const admin=await requireAdmin();
  if(typeof published!=='boolean'||!await sameOrigin()||!await allowAttempt('publish:'+admin.uid,60))return false;
  const ref=event(id);
  return afterLiveMutation(services().db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(doc.get('status')!=='Draft'||doc.get('deleting')||!isSinglesEvent(doc.get('participantType')))return false;
    tx.update(ref,{...visibilityFields(published),updatedBy:admin.uid});
    return true;
  }), v=>v===true);
}

export async function setPublicSchedule(id:string,visible:boolean){
  const admin=await requireAdmin();
  if(typeof visible!=='boolean'||!await sameOrigin()||!await allowAttempt('publish:'+admin.uid,60))return false;
  const ref=event(id);
  return afterLiveMutation(services().db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists||doc.get('deleting')||!['Draft','Live','Round complete'].includes(doc.get('status')))return false;
    if(!isSinglesEvent(doc.get('participantType'))&&!(doc.get('participantType')==='Doubles'&&doc.get('plan')?.lineups)&&!teamFixtureFromDoc(doc))return false;
    if(isPublicFixture(doc)===visible)return true;
    // No revision change: scorer sessions, match IDs, round status, logs and
    // settings remain untouched, even if the competition is actively scoring.
    tx.update(ref,{...visibilityFields(visible),updatedBy:admin.uid});
    return true;
  }), v=>v===true);
}
