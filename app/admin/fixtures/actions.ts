'use server';
import {isDeepStrictEqual} from 'node:util';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {cookies,headers} from 'next/headers';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,sameOrigin,digest,secureCookie} from '@/lib/admin-security';
import {makeRound,matches,validPlan,validScore,correctedResults,type Round,type Plan,type Results,type Names,type Result} from '@/lib/fixtures';

function event(id:string){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid event');
  return services().db.doc('events/'+id);
}
type State={results:Results;manual:Record<string,string>;claims:Record<string,{board:number;owner:string}>};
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
  return {plan,names,ids,revision:Number(doc.get('revision')||0),active:Number(doc.get('active')??-1),locked:!!doc.get('secret'),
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
const cookie=(id:string)=>'__Host-board-'+id;
export async function join(id:string,board:number,password:string){
  if(!await sameOrigin()||typeof password!=='string'||password.length>128||!await allowAttempt('board:'+id+':'+((await headers()).get('x-vercel-forwarded-for')||'local'),25))return false;
  const ref=event(id),d=await ref.get(),secret=d.get('secret');
  if(!secret||d.get('active')<0||!d.get('boards').includes(board)||!timingSafeEqual(Buffer.from(secret.hash),Buffer.from(hash(password,secret.salt))))return false;
  const token=randomBytes(32).toString('hex');
  await ref.collection('access').doc(digest(token)).create({board,salt:secret.salt,expires:Date.now()+43200000});
  (await cookies()).set(cookie(id),token,{...secureCookie,maxAge:43200});
  return true;
}
async function access(id:string,admin:boolean){
  if(admin){await requireAdmin();return {owner:'admin',board:0,salt:''}}
  const token=(await cookies()).get(cookie(id))?.value;
  if(!token)return null;
  const owner=digest(token),a=await event(id).collection('access').doc(owner).get();
  return a.exists&&a.get('expires')>Date.now()?{owner,board:Number(a.get('board')),salt:String(a.get('salt'))}:null;
}
export async function liveRound(id:string){
  const a=await access(id,false);
  if(!a)return null;
  const ref=event(id),d=await ref.get(),index=d.get('active');
  if(!d.exists||a.salt!==d.get('secret')?.salt||!d.get('boards').includes(a.board))return null;
  if(index<0)return null;
  const plan:Plan=d.get('plan'),r=plan.rounds[index],s=state(await ref.collection('rounds').doc(String(index)).get());
  const names:Names={};
  const registered=r.order.filter(v=>!plan.guests[v]);
  if(registered.length){
    const docs=await services().db.getAll(...registered.map(v=>services().db.doc('players/'+v)),{fieldMask:['firstName','surname']});
    for(const p of docs)names[p.id]=p.exists?p.get('firstName')+' '+p.get('surname'):'Removed player';
  }
  return {name:plan.name,index,r,names:{...names,...Object.fromEntries(r.order.filter(v=>plan.guests[v]).map(v=>[v,plan.guests[v]]))},board:a.board,results:s.results,manual:s.manual,
    claims:Object.fromEntries(Object.entries(s.claims).map(([k,c])=>[k,{board:c.board,mine:c.owner===a.owner}]))};
}
export async function changeMatch(id:string,index:number,key:string,action:'claim'|'release'|'result'|'advance',admin:boolean,score?:Result){
  if(!await sameOrigin()||typeof admin!=='boolean'||!Number.isInteger(index))return false;
  const a=await access(id,admin);
  if(!a)return false;
  const ref=event(id);
  return services().db.runTransaction(async tx=>{
    const d=await tx.get(ref);
    if(index<0||d.get('active')!==index||(!admin&&(a.salt!==d.get('secret').salt||!d.get('boards').includes(a.board))))return false;
    const row=ref.collection('rounds').doc(String(index)),s=state(await tx.get(row));
    const r=(d.get('plan') as Plan).rounds[index],list=matches(r,s.results,s.manual),m=list.find(v=>v.key===key);
    if(!m?.a||!m.b)return false;
    const claim=s.claims[key],result=s.results[key];
    if(action==='advance'&&admin&&result&&!r.auto){
      s.manual[key]=result.a>result.b?m.a:m.b;
    }else if(result)return false;
    else if(action==='claim'&&!claim&&!admin){
      if(list.some(v=>s.claims[v.key]&&(s.claims[v.key].board===a.board||[v.a,v.b].some(p=>p===m.a||p===m.b))))return false;
      s.claims[key]={owner:a.owner,board:a.board};
    }else if(action==='release'&&claim&&(admin||claim.owner===a.owner))delete s.claims[key];
    else if(action==='result'&&score&&(admin||claim?.owner===a.owner)){
      if(!validScore(r,m,score))return false;
      s.results[key]=score;delete s.claims[key];
    }else return false;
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
