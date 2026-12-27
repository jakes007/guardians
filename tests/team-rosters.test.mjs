import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const requireAdmin=async()=>{if(!globalThis.rosterTestAdmin)throw Error("unauthorized");return {uid:"example-admin"}};export const services=()=>({db:globalThis.rosterTestDb})'};
  if(name==='@/lib/admin-security')return {shortCircuit:true,url:'data:text/javascript,export const sameOrigin=async()=>globalThis.rosterTestOrigin;export const allowAttempt=async()=>true'};
  if(name.startsWith('@/lib/'))return next(new URL('../lib/'+name.slice(6)+'.ts',import.meta.url).href,ctx);
  if(['./fixtures','./event-guests','./team-rosters','./guest-registry','./cost-trace'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {validRosterDraft,validRosterQuery,rosterSortKey,listTeamRosters,snapshotTeamLineup}=await import('../lib/team-rosters.ts');
const {storeTeamRoster}=await import('../lib/team-roster-store.ts');
const {saveTeam,readTeams,removeTeam}=await import('../app/admin/teams/actions.ts');
hook.deregister();
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333',g='guest-44444444-4444-4444-8444-444444444444',g2='guest-55555555-5555-4555-8555-555555555555',id='team-66666666-6666-4666-8666-666666666666';
const base={id,name:'Sample Team',kind:'Teams',memberIds:[a,b,g],guests:{[g]:'Guest De Vos'},revision:0};
function mock(initial={}){
  const rows=new Map(Object.entries(initial)),reads=[],writes=[],queries=[];
  const ref=path=>({path,id:path.split('/').at(-1)});
  const snapshot=r=>({id:r.id,exists:rows.has(r.path),get:k=>rows.get(r.path)?.[k]});
  const db={doc:ref,runTransaction:async fn=>{
    let writing=false;
    const tx={get:async r=>{assert.ok(!writing);reads.push(r.path);return snapshot(r)},getAll:async(...refs)=>{assert.ok(!writing);reads.push(...refs.map(r=>r.path));return refs.map(snapshot)},create:(r,v)=>{writing=true;assert.ok(!rows.has(r.path));writes.push(r.path);rows.set(r.path,v)},update:(r,v)=>{writing=true;assert.ok(rows.has(r.path));writes.push(r.path);rows.set(r.path,{...rows.get(r.path),...v})},delete:r=>{writing=true;writes.push(r.path);rows.delete(r.path)}};
    return fn(tx);
  },collection:collection=>{
    let start='',strict=false,end='\uffff',limit=Infinity;
    const query={select:(...f)=>{queries.push(['select',...f]);return query},orderBy:f=>{queries.push(['orderBy',f]);return query},startAt:v=>{start=v;queries.push(['startAt',v]);return query},startAfter:v=>{start=v;strict=true;queries.push(['startAfter',v]);return query},endAt:v=>{end=v;queries.push(['endAt',v]);return query},limit:v=>{limit=v;queries.push(['limit',v]);return query},get:async()=>{
      const keys=[...rows.keys()].filter(k=>k.startsWith(collection+'/')).sort((a,b)=>rows.get(a).sortKey<rows.get(b).sortKey?-1:1).filter(k=>{const v=rows.get(k).sortKey;return (strict?v>start:v>=start)&&v<=end}).slice(0,limit);
      reads.push(...keys);return {docs:keys.map(k=>snapshot(ref(k)))};
    }};
    return query;
  }};
  return {rows,reads,writes,queries,db};
}
const people={['players/'+a]:{firstName:'Ann',surname:'Example'},['players/'+b]:{firstName:'Ben',surname:'Example'},['players/'+c]:{firstName:'Cal',surname:'Example'}};
test('participant validation requires two doubles members or flexible teams and unique identities',()=>{
  assert.ok(validRosterDraft(base));assert.ok(validRosterDraft({...base,kind:'Doubles',memberIds:[a,g]}));
  assert.ok(validRosterDraft({...base,memberIds:[a,b,c,g,g2],guests:{[g]:'Guest De Vos',[g2]:'Guest Two'}}));
  for(const d of [{...base,kind:'Doubles'},{...base,memberIds:[a,b],guests:{}},{...base,memberIds:[a,a,g]},{...base,guests:{}},{...base,guests:{...base.guests,[g2]:'Unused guest'}},{...base,id:'../other'},{...base,name:' '},{...base,revision:-1}]){
    assert.equal(validRosterDraft(d),false);
  }
});
test('roster saves resolve only new registered members, write guest once and preserve old snapshots',async()=>{
  const m=mock(people);
  let result=await storeTeamRoster(m.db,base,'admin');
  assert.equal(result.ok,true);assert.equal(result.changed,true);assert.equal(result.roster.revision,1);
  assert.deepEqual(m.reads,['teamRosters/'+id,'players/'+a,'players/'+b,'guestPlayers/'+g]);assert.deepEqual(m.writes,['guestPlayers/'+g,'teamRosters/'+id]);
  assert.deepEqual(result.roster.members.map(m=>m.name),['Ann Example','Ben Example','Guest De Vos']);
  const old=snapshotTeamLineup(result.roster),previous=result.roster;
  m.reads.length=0;m.writes.length=0;
  result=await storeTeamRoster(m.db,{...base,revision:1},'admin');
  assert.equal(result.changed,false);assert.deepEqual(m.reads,['teamRosters/'+id]);assert.deepEqual(m.writes,[]);
  m.reads.length=0;
  result=await storeTeamRoster(m.db,{...base,name:'Renamed Team',revision:1,memberIds:[g,a,b]},'admin');
  assert.equal(result.roster.revision,2);assert.deepEqual(m.reads,['teamRosters/'+id]);assert.deepEqual(m.writes,['teamRosters/'+id]);assert.deepEqual(old.members,previous.members);
  assert.deepEqual(result.roster.members.map(m=>m.id),[g,a,b]);
  assert.equal(snapshotTeamLineup(result.roster,[g,a]),null);assert.equal(snapshotTeamLineup(result.roster,[g,a,c]),null);
  m.reads.length=0;m.writes.length=0;
  result=await storeTeamRoster(m.db,{...base,name:'Renamed Team',revision:2,memberIds:[g,a,b,c,g2],guests:{[g]:'Guest De Vos',[g2]:'New Guest'}},'admin');
  assert.equal(result.roster.revision,3);assert.deepEqual(m.reads,['teamRosters/'+id,'players/'+c,'guestPlayers/'+g2]);assert.deepEqual(m.writes,['guestPlayers/'+g2,'teamRosters/'+id]);assert.equal(old.members.length,3);
  m.reads.length=0;m.writes.length=0;
  assert.equal((await storeTeamRoster(m.db,{...base,revision:1},'admin')).ok,false);assert.deepEqual(m.reads,['teamRosters/'+id]);assert.deepEqual(m.writes,[]);
});
test('unknown registered players or mismatching guest names fail without writes',async()=>{
  const unknown=mock({['players/'+a]:people['players/'+a]});
  assert.equal((await storeTeamRoster(unknown.db,base,'admin')).ok,false);assert.deepEqual(unknown.writes,[]);
  const conflict=mock({...people,['guestPlayers/'+g]:{name:'Different Name'}});
  assert.equal((await storeTeamRoster(conflict.db,base,'admin')).ok,false);assert.deepEqual(conflict.writes,[]);
});
test('server auth, origin checks and malformed inputs cannot touch rosters',async()=>{
  const m=mock(people);globalThis.rosterTestDb=m.db;
  globalThis.rosterTestAdmin=false;globalThis.rosterTestOrigin=true;
  await assert.rejects(()=>readTeams('',null),/unauthorized/);await assert.rejects(()=>saveTeam(base),/unauthorized/);
  globalThis.rosterTestAdmin=true;globalThis.rosterTestOrigin=false;
  assert.equal((await saveTeam(base)).ok,false);assert.deepEqual(m.reads,[]);assert.deepEqual(m.writes,[]);
  globalThis.rosterTestOrigin=true;
  await assert.rejects(()=>readTeams('abc','invalid'),/Invalid/);
  assert.equal((await saveTeam({...base,memberIds:[a,a,g]})).ok,false);assert.deepEqual(m.reads,[]);
});
test('name-prefix pagination reads a limited page plus one, with stable cursor even for duplicates',async()=>{
  const records={};
  for(let i=0;i<31;i++){
    const key='team-12345678-1234-4123-8123-'+String(i).padStart(12,'0'),name=i<25?'Alpha':'Beta';
    records['teamRosters/'+key]={name,kind:'Teams',members:[],revision:1,sortKey:rosterSortKey(name,key)};
  }
  const m=mock(records),first=await listTeamRosters(m.db,'Al',null);
  assert.equal(first.rows.length,12);assert.equal(m.reads.length,13);assert.ok(first.next);assert.ok(validRosterQuery('Al',first.next));assert.equal(validRosterQuery('Beta',first.next),false);
  m.reads.length=0;
  const second=await listTeamRosters(m.db,'Al',first.next);
  assert.equal(second.rows.length,12);assert.equal(m.reads.length,13);assert.ok(second.next);assert.ok(second.rows.every(r=>!first.rows.some(p=>p.id===r.id)));
  m.reads.length=0;
  const last=await listTeamRosters(m.db,'Al',second.next);assert.equal(last.rows.length,1);assert.equal(m.reads.length,1);assert.equal(last.next,null);
  assert.ok([...first.rows,...second.rows,...last.rows].every(r=>r.name==='Alpha'));
  assert.ok(m.queries.some(([op])=>op==='startAfter'));assert.ok(m.queries.every(([op,v])=>op!=='limit'||v===13));
});

test('register deletion requires admin, same origin and a matching revision; never touches other records',async()=>{
  const m=mock(people);globalThis.rosterTestDb=m.db;globalThis.rosterTestAdmin=true;globalThis.rosterTestOrigin=true;
  const saved=await saveTeam(base);assert.equal(saved.ok,true);
  m.reads.length=m.writes.length=0;
  globalThis.rosterTestAdmin=false;await assert.rejects(removeTeam(id,1));assert.deepEqual(m.reads,[]);
  globalThis.rosterTestAdmin=true;globalThis.rosterTestOrigin=false;assert.equal((await removeTeam(id,1)).ok,false);assert.deepEqual(m.reads,[]);
  globalThis.rosterTestOrigin=true;assert.equal((await removeTeam('../events',1)).ok,false);assert.deepEqual(m.reads,[]);
  assert.equal((await removeTeam(id,2)).ok,false);assert.deepEqual(m.writes,[]);
  m.reads.length=0;
  assert.equal((await removeTeam(id,1)).ok,true);assert.deepEqual(m.reads,['teamRosters/'+id]);assert.deepEqual(m.writes,['teamRosters/'+id]);assert.equal(m.rows.has('teamRosters/'+id),false);assert.ok(m.rows.has('guestPlayers/'+g));assert.ok(m.rows.has('players/'+a));
});
