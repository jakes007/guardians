import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const root=new URL('../',import.meta.url);
const id='a'.repeat(64),member=n=>String(n).padStart(8,'0')+'-1111-4111-8111-'+String(n).padStart(12,'0'),rosterId=n=>'team-'+member(n);
const hook=registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const requireAdmin=async()=>({uid:"mock-admin",name:"Mock Admin"});export const services=()=>({db:globalThis.teamFixtureDb})'};
  if(name==='@/lib/admin-security')return {shortCircuit:true,url:'data:text/javascript,export const allowAttempt=async()=>true;export const sameOrigin=async()=>true;export const digest=()=>"' + id + '";export const encrypt=()=>"";export const decrypt=()=>""'};
  if(name.startsWith('@/lib/'))return next(new URL('lib/'+name.slice(6)+'.ts',root).href,ctx);
  if(['./fixtures','./event-guests','./team-rosters','./team-fixtures','./guest-registry','./team-fixture-store','./scoring','./match-stats','./public-visibility'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {defaultTeamSettings,validTeamSettings,makeTeamDraftRounds,isTeamType,lineupIssue}=await import('../lib/team-fixtures.ts');
const {storeTeamFixture,updateTeamFixture}=await import('../lib/team-fixture-store.ts');
const {snapshotTeamLineup}=await import('../lib/team-rosters.ts');
const {deleteTeamRoster}=await import('../lib/team-roster-store.ts');
const {matches,makeRound}=await import('../lib/fixtures.ts');
const {createTeamFixture,saveTeamFixture,changeDoublesSchedule}=await import('../app/admin/team-fixture-actions.ts');
const {loadFixturePage,loadEditor,saveEditor,publishFixture,setPublicSchedule,finishRound,changeMatch}=await import('../app/admin/fixtures/actions.ts');
const {publicRound,spectatorFeed,boardFeed,hasConnectedBoard}=await import('../lib/live-boards.ts');
const {GET:eventsGet}=await import('../app/api/events/route.ts');
hook.deregister();
const start='2026-12-24T19:00';
function roster(n,kind='Teams'){
  return {id:rosterId(n),name:kind+' '+n,kind,members:Array.from({length:kind==='Doubles'?2:4},(_,i)=>({id:member(n*100+i),name:'Fictional '+n+' '+i})),revision:1,sortKey:'roster '+n};
}
function mock(rosters){
  const rows=new Map(rosters.map(r=>['teamRosters/'+r.id,r])),reads=[],writes=[];
  const ref=p=>({path:p,id:p.split('/').at(-1),get:async()=>{reads.push(p);return snap(p)},collection:()=>{throw Error('Draft must not access scoring or player collections')}});
  const snap=p=>({id:p.split('/').at(-1),exists:rows.has(p),get:k=>rows.get(p)?.[k]});
  const db={doc:ref,collection:name=>{assert.equal(name,'events');return {where:()=>({select:()=>({get:async()=>({docs:[...rows.keys()].filter(p=>p.startsWith('events/')).map(p=>{reads.push(p);return {...snap(p),ref:ref(p)}})})})})}},runTransaction:async fn=>fn({
    get:async r=>{reads.push(r.path);return snap(r.path)},
    getAll:async(...refs)=>{reads.push(...refs.map(r=>r.path));return refs.map(r=>snap(r.path))},
    create:(r,v)=>{assert.ok(!rows.has(r.path));writes.push(r.path);rows.set(r.path,v)},
    update:(r,v)=>{assert.ok(rows.has(r.path));writes.push(r.path);rows.set(r.path,{...rows.get(r.path),...v})},delete:r=>{writes.push(r.path);rows.delete(r.path)}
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

function local(n,kind='Doubles',saveForFuture=false){
  const r=roster(n,kind);return {...snapshotTeamLineup({...r,revision:0}),saveForFuture};
}
function seedPlayers(m,lineups){
  for(const l of lineups)for(const member of l.members)if(!member.id.startsWith('guest-'))m.rows.set('players/'+member.id,{firstName:'Canonical',surname:member.id.slice(0,8)});
}
test('competition-only lineups create a single event document without any register reads or writes',async()=>{
  const a=local(1),b=local(2),m=mock([]);seedPlayers(m,[a,b]);
  const settings=defaultTeamSettings('Knockout',[a,b],[1]);
  const result=await storeTeamFixture(m.db,id,'admin','Event',start,'Doubles',settings);
  assert.equal(result.ok,true);assert.deepEqual(m.reads,['events/'+id,...[a,b].flatMap(r=>r.members.map(m=>'players/'+m.id))]);
  assert.deepEqual(m.writes,['events/'+id]);assert.equal(result.draft.rosters[0].rosterRevision,0);
  assert.ok(result.draft.rosters[0].members.every(m=>m.name.startsWith('Canonical')));
  const next=defaultTeamSettings('Knockout',result.draft.rosters,[1]);
  m.reads.length=m.writes.length=0;
  assert.equal((await updateTeamFixture(m.db,id,'admin',1,next)).changed,false);
  assert.deepEqual(m.reads,['events/'+id]);assert.deepEqual(m.writes,[]);
});
test('optional reusable registration is saved atomically with competition and guest, only once',async()=>{
  const a=local(1,'Doubles',true),b=local(2),g='guest-'+member(9999);
  a.members[1]={id:g,name:'Guest Example'};
  const m=mock([]);seedPlayers(m,[a,b]);
  const settings=defaultTeamSettings('Knockout',[a,b],[1]);
  let result=await storeTeamFixture(m.db,id,'admin','Event',start,'Doubles',settings);
  assert.equal(result.ok,true);assert.deepEqual(m.writes,['guestPlayers/'+g,'teamRosters/'+a.rosterId,'events/'+id]);
  assert.equal(m.rows.get('teamRosters/'+a.rosterId).revision,1);assert.equal(result.draft.rosters[0].rosterRevision,1);assert.equal(result.draft.rosters[1].rosterRevision,0);
  assert.equal(result.draft.rosters[0].saveForFuture,undefined);
  const snapshot=structuredClone(m.rows.get('events/'+id));
  m.reads.length=m.writes.length=0;
  assert.equal((await deleteTeamRoster(m.db,a.rosterId,2)).ok,false);assert.deepEqual(m.writes,[]);
  m.reads.length=0;
  assert.equal((await deleteTeamRoster(m.db,a.rosterId,1)).ok,true);assert.deepEqual(m.reads,['teamRosters/'+a.rosterId]);assert.deepEqual(m.writes,['teamRosters/'+a.rosterId]);
  assert.equal(m.rows.has('teamRosters/'+a.rosterId),false);assert.deepEqual(m.rows.get('events/'+id),snapshot);assert.ok(m.rows.has('guestPlayers/'+g));
  m.reads.length=m.writes.length=0;
  result=await updateTeamFixture(m.db,id,'admin',1,{...defaultTeamSettings('Knockout',result.draft.rosters,[1,2])});
  assert.equal(result.ok,true);assert.deepEqual(m.reads,['events/'+id]);assert.deepEqual(m.writes,['events/'+id]);assert.deepEqual(result.draft.rosters,snapshot.teamDraft.rosters);
});
test('local lineup edits reuse known members, validate new identities and reject forged guests or duplicate players before writes',async()=>{
  const a=local(1),b=local(2),m=mock([]);seedPlayers(m,[a,b]);
  let result=await storeTeamFixture(m.db,id,'admin','Event',start,'Doubles',defaultTeamSettings('Both',[a,b],[1]));
  assert.equal(result.ok,true);const lineups=result.draft.rosters;
  const edited={...lineups[0],name:'Renamed',members:[lineups[0].members[0],{id:member(20000),name:'Fake client name'}]};
  m.rows.set('players/'+member(20000),{firstName:'Real',surname:'Name'});
  m.reads.length=m.writes.length=0;
  result=await updateTeamFixture(m.db,id,'admin',1,defaultTeamSettings('Both',[edited,lineups[1]],[1]));
  assert.equal(result.ok,true);assert.deepEqual(m.reads,['events/'+id,'players/'+member(20000)]);assert.deepEqual(m.writes,['events/'+id]);assert.equal(result.draft.rosters[0].members[1].name,'Real Name');
  const overlap={...edited,members:[lineups[1].members[0],edited.members[1]]};
  m.reads.length=m.writes.length=0;
  assert.equal((await updateTeamFixture(m.db,id,'admin',2,defaultTeamSettings('Both',[overlap,lineups[1]],[1]))).ok,false);assert.deepEqual(m.writes,[]);
  const bad={...edited,members:[{id:member(99999),name:'Forged'},edited.members[1]]};
  assert.equal((await updateTeamFixture(m.db,id,'admin',2,defaultTeamSettings('Both',[bad,lineups[1]],[1]))).ok,false);assert.deepEqual(m.writes,[]);
  const foreign={...defaultTeamSettings('Both',[edited,lineups[1]],[1])};foreign.rosters[0].temporary.id=rosterId(123);
  assert.equal(validTeamSettings(foreign),false);
});

test('doubles publish and activate saved snapshots; public schedules and Up Next agree without scoring reads or writes',async()=>{
  for(const format of ['Round robin','Knockout','Double elimination','Both']){
    const rosters=[1,2,3,4].map(n=>roster(n,'Doubles')),m=mock(rosters);
    globalThis.teamFixtureDb=m.db;
    let result=await storeTeamFixture(m.db,id,'admin','Sample doubles', '2099-12-24T19:00','Doubles',defaultTeamSettings(format,rosters.map(snapshot=>snapshotTeamLineup(snapshot)),[1,3]));
    assert.ok(result.ok);
    const document='events/'+id;
    m.reads.length=m.writes.length=0;
    assert.equal(await publicRound(id),null);
    assert.deepEqual(m.reads,[document]);
    m.reads.length=0;
    result=await changeDoublesSchedule(id,1,'publish');
    assert.ok(result.ok);assert.equal(result.draft.published,true);assert.equal(result.draft.active,-1);
    assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[document]);
    assert.equal(m.rows.get(document).status,'Draft');
    m.reads.length=m.writes.length=0;
    let projected=await publicRound(id);
    assert.equal(projected.active,undefined);assert.equal(projected.scheduleOnly,true);
    assert.equal(projected.rounds[0].r.kind,format==='Both'?'Round robin':format);
    assert.deepEqual(Object.values(projected.rounds[0].names),rosters.map(r=>r.name));
    assert.doesNotMatch(JSON.stringify(projected),/team-|private|secret|rosterId|rosterRevision/);
    assert.deepEqual(Object.values(projected.rounds[0].lineups),rosters.map(r=>r.members.map(m=>m.name)));
    assert.ok(Object.keys(projected.rounds[0].lineups).every(key=>/^s\d+$/.test(key)));
    for(const roster of rosters)for(const member of roster.members)assert.ok(!JSON.stringify(projected).includes(member.id));
    assert.deepEqual(m.reads,[document]);
    const pre=await (await eventsGet(new Request('http://local/api/events'))).json();
    assert.equal(pre[0].id,id);assert.equal(pre[0].active,false);assert.match(pre[0].format,/^Doubles/);
    m.reads.length=m.writes.length=0;
    const noop=await changeDoublesSchedule(id,2,'publish');assert.ok(noop.ok);assert.equal(noop.changed,false);assert.deepEqual(m.writes,[]);
    assert.equal((await changeDoublesSchedule(id,1,'start')).ok,false);assert.deepEqual(m.writes,[]);
    m.reads.length=0;
    result=await changeDoublesSchedule(id,2,'start');assert.ok(result.ok);assert.equal(result.draft.active,0);
    assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[document]);
    assert.equal(m.rows.get(document).status,'Live');assert.equal(m.rows.get(document).plan,undefined);assert.equal(m.rows.get(document).secret,undefined);
    m.reads.length=m.writes.length=0;
    const view=await loadFixturePage(id);assert.equal(view.kind,'team');assert.equal(view.draft.active,0);assert.deepEqual(m.reads,[document]);
    assert.equal((await saveTeamFixture(id,3,defaultTeamSettings(format,result.draft.rosters,[1,3]))).ok,false);
    assert.equal(await finishRound(id,0),false);assert.equal(await loadEditor(id),null);assert.equal(await publishFixture(id,false),false);assert.deepEqual(m.writes,[]);
    const activeSnapshot=structuredClone(m.rows.get(document));
    assert.equal(await setPublicSchedule(id,false),true);
    assert.deepEqual(m.rows.get(document),{...activeSnapshot,published:false,publicHidden:true,updatedBy:'mock-admin'});
    assert.equal(await publicRound(id),null);
    assert.deepEqual(await spectatorFeed(),[]);
    assert.equal((await boardFeed(true))[0].id,id);
    assert.equal((await loadFixturePage(id)).draft.active,0);
    assert.deepEqual(await (await eventsGet(new Request('http://local/api/events'))).json(),[]);
    assert.equal(await setPublicSchedule(id,true),true);
    assert.equal(m.rows.get(document).scheduleStartedAt,activeSnapshot.scheduleStartedAt);
    assert.equal(m.rows.get(document).revision,activeSnapshot.revision);
    m.reads.length=0;
    projected=await publicRound(id);assert.equal(projected.active,projected.rounds[0].roundId);assert.deepEqual(m.reads,[document]);
    if(format==='Both'){assert.equal(projected.stages.length,2);assert.equal(projected.stages[1].layout.places,4);assert.equal(projected.rounds.length,1)}
    m.reads.length=0;
    const [feed]=await spectatorFeed();assert.equal(feed.roundId,projected.active);assert.equal(feed.scheduleOnly,true);assert.deepEqual(feed.boards,[]);
    assert.ok(feed.upcoming.length>0&&feed.upcoming.length<=3);assert.ok(feed.upcoming.every(v=>v.players.every(n=>Object.values(projected.rounds[0].names).includes(n))));
    assert.deepEqual(m.reads,[document]);assert.equal(await hasConnectedBoard(),false);
    const live=await (await eventsGet(new Request('http://local/api/events'))).json();assert.equal(live[0].active,true);
    m.reads.length=m.writes.length=0;
    result=await changeDoublesSchedule(id,3,'stop');assert.ok(result.ok);assert.equal(result.draft.active,-1);assert.equal(result.draft.published,true);assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[document]);
    result=await changeDoublesSchedule(id,4,'unpublish');assert.ok(result.ok);assert.equal(await publicRound(id),null);
  }
});
test('team schedules publish without enabling scoring and malformed operations remain protected',async()=>{
  const rosters=[roster(1),roster(2)],m=mock(rosters);globalThis.teamFixtureDb=m.db;
  assert.ok((await storeTeamFixture(m.db,id,'admin','Team event',start,'Teams',defaultTeamSettings('Knockout',rosters.map(r=>snapshotTeamLineup(r)),[1]))).ok);
  m.writes.length=0;assert.equal((await changeDoublesSchedule(id,1,'publish')).ok,false);assert.equal((await changeDoublesSchedule(id,1,'start')).ok,false);assert.equal((await changeDoublesSchedule(id,1,'bogus')).ok,false);assert.equal(await publicRound(id),null);assert.deepEqual(m.writes,[]);
});

test('public visibility is independent of draft, active and completed competitions',async()=>{
  const m=mock([]);globalThis.teamFixtureDb=m.db;
  const document='events/'+id;
  for(const status of ['Draft','Live','Round complete']){
    const row={name:'Sample',start:'2099-12-24T19:00',status,active:status==='Live'?0:-1,revision:5,published:status==='Draft',plan:{name:'Sample',boards:[1],guests:{a:'Sample A',b:'Sample B'},rounds:[makeRound(['a','b'])]},scoringHistory:{visits:[60,45]},secret:{salt:'private'}};
    m.rows.set(document,structuredClone(row));
    m.reads.length=m.writes.length=0;
    assert.equal(await setPublicSchedule(id,false),true);
    assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[document]);
    assert.deepEqual(m.rows.get(document),{...row,published:false,publicHidden:true,updatedBy:'mock-admin'});
    assert.equal(await publicRound(id),null);
    assert.deepEqual(await (await eventsGet(new Request('http://local/api/events'+(status==='Round complete'?'?archive=1':'')))).json(),[]);
    if(status==='Live')assert.deepEqual(await spectatorFeed(),[]);
    m.writes.length=0;
    assert.equal(await setPublicSchedule(id,false),true);assert.deepEqual(m.writes,[]);
    assert.equal(await setPublicSchedule(id,true),true);assert.deepEqual(m.writes,[document]);
    assert.deepEqual(m.rows.get(document),{...row,published:true,publicHidden:false,updatedBy:'mock-admin'});
    if(status==='Draft'){const schedule=await publicRound(id);assert.equal(schedule.scheduleOnly,true);assert.equal(schedule.participantType,'Singles');assert.deepEqual(Object.values(schedule.rounds[0].names),['Sample A','Sample B'])}
  }
  const rosters=[roster(1),roster(2)],team=mock(rosters);globalThis.teamFixtureDb=team.db;
  assert.ok((await storeTeamFixture(team.db,id,'admin','Sample team','2099-12-24T19:00','Teams',defaultTeamSettings('Knockout',rosters.map(r=>snapshotTeamLineup(r)),[1]))).ok);
  assert.equal(await setPublicSchedule(id,true),true);
  assert.equal((await publicRound(id)).participantType,'Teams');
  assert.equal((await loadFixturePage(id)).draft.published,true);
  assert.equal((await changeDoublesSchedule(id,1,'start')).ok,false);
  assert.equal(await setPublicSchedule(id,false),true);
  assert.equal(await publicRound(id),null);
});
