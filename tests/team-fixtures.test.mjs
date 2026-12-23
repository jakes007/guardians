import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const root=new URL('../',import.meta.url);
const id='a'.repeat(64),member=n=>String(n).padStart(8,'0')+'-1111-4111-8111-'+String(n).padStart(12,'0'),rosterId=n=>'team-'+member(n);
const hook=registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const requireAdmin=async()=>({uid:"mock-admin",name:"Mock Admin"});export const services=()=>({db:globalThis.teamFixtureDb})'};
  if(name==='@/lib/admin-security')return {shortCircuit:true,url:'data:text/javascript,export const allowAttempt=async()=>true;export const sameOrigin=async()=>true;export const digest=()=>"' + id + '";export const encrypt=()=>"";export const decrypt=()=>""'};
  if(name.startsWith('@/lib/'))return next(new URL('lib/'+name.slice(6)+'.ts',root).href,ctx);
  if(['./fixtures','./event-guests','./team-rosters','./team-fixtures','./guest-registry','./team-fixture-store','./scoring','./match-stats'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {defaultTeamSettings,validTeamSettings,makeTeamDraftRounds,isTeamType,lineupIssue}=await import('../lib/team-fixtures.ts');
const {storeTeamFixture,updateTeamFixture}=await import('../lib/team-fixture-store.ts');
const {snapshotTeamLineup}=await import('../lib/team-rosters.ts');
const {matches,makeRound}=await import('../lib/fixtures.ts');
const {createTeamFixture,saveTeamFixture}=await import('../app/admin/team-fixture-actions.ts');
const {loadFixturePage,loadEditor,saveEditor,publishFixture,finishRound,changeMatch}=await import('../app/admin/fixtures/actions.ts');
const {publicRound}=await import('../lib/live-boards.ts');
hook.deregister();
const start='2026-12-24T19:00';
function roster(n,kind='Teams'){
  return {id:rosterId(n),name:kind+' '+n,kind,members:Array.from({length:kind==='Doubles'?2:4},(_,i)=>({id:member(n*100+i),name:'Fictional '+n+' '+i})),revision:1,sortKey:'roster '+n};
}
function mock(rosters){
  const rows=new Map(rosters.map(r=>['teamRosters/'+r.id,r])),reads=[],writes=[];
  const ref=p=>({path:p,id:p.split('/').at(-1),get:async()=>{reads.push(p);return snap(p)},collection:()=>{throw Error('Draft must not access scoring or player collections')}});
  const snap=p=>({id:p.split('/').at(-1),exists:rows.has(p),get:k=>rows.get(p)?.[k]});
  const db={doc:ref,runTransaction:async fn=>fn({
    get:async r=>{reads.push(r.path);return snap(r.path)},
    getAll:async(...refs)=>{reads.push(...refs.map(r=>r.path));return refs.map(r=>snap(r.path))},
    create:(r,v)=>{assert.ok(!rows.has(r.path));writes.push(r.path);rows.set(r.path,v)},
    update:(r,v)=>{assert.ok(rows.has(r.path));writes.push(r.path);rows.set(r.path,{...rows.get(r.path),...v})}
  })};
  return {rows,reads,writes,db};
}
test('all formats generate valid protected doubles and team drafts with snapshot-only roster reads',async()=>{
  for(const kind of ['Doubles','Teams'])for(const format of ['Round robin','Knockout','Double elimination','Both']){
    const rosters=[1,2,3,4].map(n=>roster(n,kind)),lineups=rosters.map(r=>snapshotTeamLineup(r)),settings=defaultTeamSettings(format,lineups,[1,3]),m=mock(rosters);
    assert.ok(validTeamSettings(settings));
    const result=await storeTeamFixture(m.db,id,'admin','Fictional event',start,kind,settings);
    assert.equal(result.ok,true);const row=m.rows.get('events/'+id);
    assert.equal(row.status,'Draft');assert.equal(row.active,-1);assert.equal(row.published,false);assert.equal(row.plan,undefined);assert.equal(row.secret,undefined);assert.equal(row.participantType,kind);
    assert.deepEqual(m.reads,['events/'+id,...rosters.map(r=>'teamRosters/'+r.id)]);assert.deepEqual(m.writes,['events/'+id]);
    const rounds=makeTeamDraftRounds(format,lineups,settings.groups,settings.qualifiers,false);assert.deepEqual(rounds.map(r=>r.r.kind),format==='Both'?['Round robin','Knockout']:[format]);
    assert.ok(matches(rounds[0].r).length>0);
    if(format==='Round robin')assert.equal(matches(rounds[0].r).length,6);
    if(format==='Double elimination')assert.equal(rounds[0].r.stages.at(-1).name,'Reset final');
    if(format==='Both'){assert.equal(rounds[1].upcoming,true);assert.ok(Object.values(rounds[1].names).every(n=>n==='To be decided'))}
  }
});
test('editing settings and reordering reads only event; new lineups are batched, unchanged and historical copied data preserved',async()=>{
  const rosters=[1,2,3,4,5].map(n=>roster(n)),lineups=rosters.slice(0,4).map(r=>snapshotTeamLineup(r)),m=mock(rosters);
  const settings=defaultTeamSettings('Both',lineups,[1,2,3]);
  let result=await storeTeamFixture(m.db,id,'admin','Fictional event',start,'Teams',settings);
  assert.equal(result.ok,true);const original=structuredClone(result.draft.rosters);
  m.rows.get('teamRosters/'+rosters[0].id).name='New registry name';m.rows.get('teamRosters/'+rosters[0].id).revision=2;
  m.reads.length=0;m.writes.length=0;
  result=await updateTeamFixture(m.db,id,'admin',1,settings);
  assert.equal(result.changed,false);assert.deepEqual(m.reads,['events/'+id]);assert.deepEqual(m.writes,[]);
  m.reads.length=0;
  const edited={...settings,groups:2,qualifiers:2,rosters:[...settings.rosters].reverse()};
  result=await updateTeamFixture(m.db,id,'admin',1,edited);
  assert.equal(result.ok,true);assert.deepEqual(m.reads,['events/'+id]);assert.deepEqual(m.writes,['events/'+id]);assert.deepEqual(result.draft.rosters,[...original].reverse());assert.equal(makeTeamDraftRounds('Both',result.draft.rosters,2,2,false)[1].r.count,2);
  m.reads.length=0;m.writes.length=0;
  const expanded={...edited,rosters:[...edited.rosters,{rosterId:rosters[4].id,rosterRevision:1}]};
  result=await updateTeamFixture(m.db,id,'admin',2,expanded);
  assert.equal(result.ok,true);assert.deepEqual(m.reads,['events/'+id,'teamRosters/'+rosters[4].id]);assert.deepEqual(m.writes,['events/'+id]);
  m.reads.length=0;m.writes.length=0;
  result=await updateTeamFixture(m.db,id,'admin',1,settings);assert.equal(result.ok,false);assert.deepEqual(m.reads,['events/'+id]);assert.deepEqual(m.writes,[]);
});
test('wrong roster type, duplicate players, stale revision and invalid settings cannot create drafts',async()=>{
  const a=roster(1),b=roster(2);b.members[0]=a.members[0];
  const m=mock([a,b]),settings=defaultTeamSettings('Knockout',[snapshotTeamLineup(a),snapshotTeamLineup(b)],[1]);
  assert.match(lineupIssue([snapshotTeamLineup(a),snapshotTeamLineup(b)],'Teams'),/more than one/);
  assert.equal((await storeTeamFixture(m.db,id,'admin','Event',start,'Teams',settings)).ok,false);assert.deepEqual(m.writes,[]);
  assert.equal((await storeTeamFixture(m.db,id,'admin','Event',start,'Doubles',settings)).ok,false);assert.deepEqual(m.writes,[]);
  assert.equal((await storeTeamFixture(m.db,id,'admin','Event',start,'Teams',{...settings,rosters:[settings.rosters[0],{...settings.rosters[1],rosterRevision:2}]})).ok,false);assert.deepEqual(m.writes,[]);
  assert.equal(validTeamSettings({...settings,rosters:[settings.rosters[0],settings.rosters[0]]}),false);
  assert.equal(validTeamSettings({...settings,groups:20}),false);
  assert.equal(validTeamSettings({...settings,qualifiers:1}),false);
  assert.equal(isTeamType('Singles'),false);
});
test('server routes read draft once and old singles activation and public publication refuse protected team draft',async()=>{
  const rosters=[roster(1,'Doubles'),roster(2,'Doubles')],m=mock(rosters);globalThis.teamFixtureDb=m.db;
  const settings=defaultTeamSettings('Knockout',rosters.map(r=>snapshotTeamLineup(r)),[1]);
  assert.equal((await createTeamFixture('Event',start,'Doubles',settings)).ok,true);
  m.reads.length=0;m.writes.length=0;
  const view=await loadFixturePage(id);assert.equal(view.kind,'team');assert.deepEqual(m.reads,['events/'+id]);
  assert.equal(await loadEditor(id),null);
  assert.equal(await publishFixture(id,true),false);
  assert.equal(await finishRound(id,0),false);
  assert.equal(await changeMatch(id,0,'k0','result',1,{a:1,b:0}),false);
  const ids=[member(1),member(2)],plan={name:'Fixture',details:'',boards:[1],guests:{},excluded:[],season:[],rounds:[makeRound(ids)]};
  assert.match(await saveEditor(id,1,plan,ids,'sample123',0),/scoring is not available/i);
  assert.equal(await publicRound(id),null);
  assert.deepEqual(m.writes,[]);assert.ok(m.reads.every(x=>x==='events/'+id));
  assert.equal((await saveTeamFixture(id,1,settings)).ok,true);
  assert.deepEqual(m.writes,[]);
});
