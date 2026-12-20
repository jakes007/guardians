'use server';
import {isDeepStrictEqual} from 'node:util';
import {randomBytes,scryptSync} from 'node:crypto';
import {tally,type Game} from '@/lib/scoring';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,sameOrigin} from '@/lib/admin-security';
import {makeRound,matches,validPlan,validScore,correctedResults,type Round,type Plan,type Results,type Names,type Result} from '@/lib/fixtures';

function event(id:string){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid event');
  return services().db.doc('events/'+id);
}
type State={results:Results;manual:Record<string,string>;claims:Record<string,{board:number;game?:Game;version?:number;token?:string}>};
function state(d:FirebaseFirestore.DocumentSnapshot):State{
  return {results:d.get('results')||{},manual:d.get('manual')||{},claims:d.get('claims')||{}};
}
function hash(value:string,salt:string){return scryptSync(value,salt,32,{N:16384}).toString('hex')}
export async function loadEditor(id:string){
  await requireAdmin();
  const ref=event(id),doc=await ref.get();
  if(!doc.exists)return null;
  const ids:string[]=doc.get('ids')||[];
  const players=await services().db.collection('players').select('firstName','surname').get();
  const names:Names={};
  for(const p of players.docs)names[p.id]=p.get('firstName')+' '+p.get('surname');
  const format=doc.get('format')||'';
  const rounds=[makeRound(ids)];
  if(format==='Knockout'||format==='Single elimination')rounds.pop();
  if(format!=='Round robin')rounds.push(makeRound(ids,'Knockout'));
  const plan:Plan=doc.get('plan')||{name:doc.get('name'),details:'',boards:doc.get('boards')||[1,2,3],guests:{},excluded:[],season:[],rounds};
  const history=await ref.collection('rounds').get();
  const stations=doc.get('active')>=0?await ref.collection('stations').get():null;
  const connected=stations?.docs.filter(d=>d.get('seen')>Date.now()-45000&&d.get('expires')>Date.now()&&
    d.get('salt')===doc.get('secret')?.salt).map(d=>Number(d.id))||[];
  return {plan,names,ids,connected,revision:Number(doc.get('revision')||0),active:Number(doc.get('active')??-1),locked:!!doc.get('secret'),
    history:Object.fromEntries(history.docs.map(d=>[d.id,state(d)])) as Record<string,State>};
}
export async function saveEditor(id:string,revision:number,plan:Plan,ids:string[],password:string,start:number){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('plan:'+admin.uid,100)||typeof password!=='string'||password.length>128||
    (password.length>0&&password.length<6)||!Number.isInteger(start)||start< -1||start>=plan.rounds.length||
    !Array.isArray(ids)||ids.some(v=>!/^[-a-f0-9]{36}$/.test(v))||JSON.stringify(plan).length>150000||!validPlan(plan,ids))return 'Check the rounds, player counts, settings and password (6 to 128 characters).';
  const ref=event(id),db=services().db,salt=randomBytes(16).toString('hex');
  const secret=password?{salt,hash:hash(password,salt)}:null;
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists||(doc.get('revision')||0)!==revision)return 'This event changed. Reload before saving.';
    const active=doc.get('active')??-1;
    if(active!==-1)return 'Finish the live round before editing.';
    const history=await tx.get(ref.collection('rounds'));
    const prior:Plan=doc.get('plan');
    for(const d of history.docs){
      const index=Number(d.id);
      if(index===start||!isDeepStrictEqual(prior.rounds[index],plan.rounds[index]))return 'Completed rounds are locked.';
    }
    if(ids.length&&(await tx.getAll(...ids.map(v=>db.doc('players/'+v)))).some(p=>!p.exists))return 'Remove missing players before saving.';
    if(start>=0){
      if(!secret&&!doc.get('secret'))return 'Set an event password to open board access.';
      tx.create(ref.collection('rounds').doc(String(start)),{started:Date.now(),results:{},claims:{},manual:{}});
    }
    tx.update(ref,{name:plan.name,ids,plan,boards:plan.boards,format:plan.rounds.map(r=>r.kind).join(' | '),
      status:start>=0?'Live':'Draft',active:start,revision:revision+1,updatedBy:admin.uid,...(secret?{secret}:{})});
    return '';
  });
}
export async function finishRound(id:string,index:number){
  await requireAdmin();
  if(!await sameOrigin())return false;
  const ref=event(id);
  return services().db.runTransaction(async tx=>{
    const d=await tx.get(ref);
    if(d.get('active')!==index||index<0)return false;
    const row=ref.collection('rounds').doc(String(index)),s=state(await tx.get(row));
    const r=(d.get('plan') as Plan).rounds[index];
    if(matches(r,s.results,s.manual).some(m=>!s.results[m.key]||(r.kind!=='Round robin'&&!r.auto&&!s.manual[m.key])))return false;
    tx.update(row,{finished:Date.now()});
    tx.update(ref,{active:-1,status:'Round complete',revision:d.get('revision')+1});
    return true;
  });
}
export async function changeMatch(id:string,index:number,key:string,action:'release'|'result'|'advance',revision:number,score?:Result){
  await requireAdmin();
  if(!await sameOrigin()||!Number.isInteger(index)||index<0)return false;
  const ref=event(id);
  return services().db.runTransaction(async tx=>{
    const d=await tx.get(ref);
    if(d.get('active')!==index||d.get('revision')!==revision)return false;
    const row=ref.collection('rounds').doc(String(index)),s=state(await tx.get(row));
    const r=(d.get('plan') as Plan).rounds[index],m=matches(r,s.results,s.manual).find(v=>v.key===key);
    if(!m?.a||!m.b)return false;
    const claim=s.claims[key],result=s.results[key];
    if(action==='advance'&&result&&!r.auto){
      s.manual[key]=result.a>result.b?m.a:m.b;
    }else if(result)return false;
    else if(action==='release'&&claim&&!claim.game?.visits.length&&!claim.game?.legs.some(Boolean))delete s.claims[key];
    else if(action==='result'&&score&&!claim&&validScore(r,m,score))s.results[key]=score;
    else return false;
    tx.update(row,{...s});return true;
  });
}

export async function reviseCompleted(id:string,revision:number,index:number,change:'delete'|{round:Round;results:Results}){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('plan:'+admin.uid,100)||!Number.isInteger(index)||index<0)
    return 'Unable to change this round.';
  const ref=event(id),rows=ref.collection('rounds');
  return services().db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists||doc.get('revision')!==revision)return 'This event changed. Reload before editing.';
    if(doc.get('active')!==-1)return 'Finish the live round first.';
    const plan:Plan=doc.get('plan'),original=plan.rounds[index];
    const row=await tx.get(rows.doc(String(index)));
    if(!original||!row.get('finished'))return 'Select a completed round.';
    const meta={revision:revision+1,updatedBy:admin.uid};
    if(change==='delete'){
      // History can have gaps where a later round was played before an earlier draft.
      const history=await tx.get(rows);
      const games=await tx.get(ref.collection('games').where('started','==',row.get('started')).select());
      for(const game of games.docs)tx.delete(game.ref);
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
      plan.rounds[index]=round;
      if(JSON.stringify(plan).length>150000||!validPlan(plan,doc.get('ids'))||
        (['order','kind','groups','count','placement','third','auto'] as const).some(k=>!isDeepStrictEqual(round[k],original[k])))
        return 'Check the settings. Completed pairings cannot be changed.';
      const checked=correctedResults(round,state(row).results,results);
      if(checked.error)return checked.error;
      tx.update(row.ref,{results,manual:checked.manual});
      tx.update(ref,{...meta,plan});
    }
    return '';
  });
}

export async function liveBoards(){
  await requireAdmin();
  const db=services().db;
  const events=await db.collection('events').where('status','==','Live').get();
  return Promise.all(events.docs.map(async doc=>{
    const plan:Plan=doc.get('plan'),index=doc.get('active');
    const r=plan.rounds[index];
    const [round,stations]=await Promise.all([
      doc.ref.collection('rounds').doc(String(index)).get(),
      doc.ref.collection('stations').get()
    ]);
    const {claims,manual,results}=state(round);
    const list=matches(r,results,manual);
    const names:Names={...plan.guests};
    const active=list.filter(m=>claims[m.key]);
    const ids=[...new Set(active.flatMap(m=>[m.a,m.b]).filter(id=>!names[id]))];
    if(ids.length){
      const players=await db.getAll(...ids.map(id=>db.doc('players/'+id)),{fieldMask:['firstName','surname']});
      for(const p of players)names[p.id]=p.exists?p.get('firstName')+' '+p.get('surname'):'Removed player';
    }
    const boards=plan.boards.map(board=>{
      const station=stations.docs.find(d=>d.id===String(board));
      const online=!!station&&station.get('seen')>Date.now()-45000&&station.get('expires')>Date.now()&&station.get('salt')===doc.get('secret')?.salt;
      const match=active.find(m=>claims[m.key].board===board);
      const game=match&&claims[match.key].game;
      const score=match&&game?tally(game,r,match):null;
      return {board,online,players:match?[names[match.a],names[match.b]]:[],
        left:score?.left||[r.game,r.game],legs:score?.legs||[0,0]};
    });
    return {id:doc.id,name:plan.name,boards};
  }));
}
