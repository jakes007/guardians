import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const root=new URL('../',import.meta.url);
const id='a'.repeat(64),member=n=>String(n).padStart(8,'0')+'-1111-4111-8111-'+String(n).padStart(12,'0'),rosterId=n=>'team-'+member(n);
const hook=registerHooks({resolve(name,ctx,next){
  if(name==="server-only")return {shortCircuit:true,url:"data:text/javascript,export{}"};
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const requireAdmin=async()=>({uid:"mock-admin",name:"Mock Admin"});export const services=()=>({db:globalThis.teamFixtureDb})'};
  if(name==='@/lib/admin-security')return {shortCircuit:true,url:'data:text/javascript,export const allowAttempt=async()=>true;export const sameOrigin=async()=>true;export const digest=()=>"' + id + '";export const encrypt=v=>Buffer.from(v).toString("base64url");export const decrypt=v=>Buffer.from(v,"base64url").toString("utf8")'};
  if(name.startsWith('@/lib/'))return next(new URL('lib/'+name.slice(6)+'.ts',root).href,ctx);
  if(['./fixtures','./event-guests','./team-rosters','./team-fixtures','./guest-registry','./team-fixture-store','./scoring','./match-stats','./public-visibility','./cost-trace','./live-change-policy'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {defaultTeamSettings,validTeamSettings,makeTeamDraftRounds,isTeamType,lineupIssue,defaultTeamRoundRule,normalizeTeamRoundRules}=await import('../lib/team-fixtures.ts');
const {storeTeamFixture,updateTeamFixture}=await import('../lib/team-fixture-store.ts');
const {snapshotTeamLineup}=await import('../lib/team-rosters.ts');
const {deleteTeamRoster}=await import('../lib/team-roster-store.ts');
const {matches,makeRound,validScore,standings,groups,groupMatches}=await import('../lib/fixtures.ts');
const {createTeamFixture,saveTeamFixture,changeDoublesSchedule,showTeamPassword}=await import('../app/admin/team-fixture-actions.ts');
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
    const row={name:'Sample',start:'2099-12-24T19:00',boards:[1,3],status,active:status==='Live'?0:-1,revision:5,published:status==='Draft',plan:{name:'Sample',boards:[1],guests:{a:'Sample A',b:'Sample B'},rounds:[makeRound(['a','b'])]},scoringHistory:{visits:[60,45]},secret:{salt:'private'}};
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
    const [event]=await (await eventsGet(new Request('http://local/api/events'+(status==='Round complete'?'?archive=1':'')))).json();
    assert.equal(event.boardCount,2);
    assert.equal(event.active,status==='Live');
    for(const field of ['boards','plan','secret','scoringHistory'])assert.equal(field in event,false);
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

test('doubles round rules save and project exact legs, draws and points without extra reads',async()=>{
  const rosters=[1,2,3,4].map(n=>roster(n,'Doubles')),lineups=rosters.map(r=>snapshotTeamLineup(r)),m=mock(rosters);globalThis.teamFixtureDb=m.db;
  const document='events/'+id;
  const settings=defaultTeamSettings('Both',lineups,[1,2]);
  let result=await storeTeamFixture(m.db,id,'admin','Rule test','2099-12-24T19:00','Doubles',settings);
  assert.equal(result.ok,true);assert.equal(result.draft.rules,undefined);
  // Existing drafts default to first to one, no draws or points, without migration.
  m.reads.length=m.writes.length=0;
  result=await saveTeamFixture(id,1,{...settings,rules:{}});
  assert.equal(result.changed,false);assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[]);
  const rr={...defaultTeamRoundRule(),legs:4,best:true,draw:true,points:true,win:3,tie:1,loss:0};
  const ko={...defaultTeamRoundRule(),legs:3,best:false,stages:{'Final':{legs:7,best:true},'Third place':{legs:2,best:false}}};
  const ruleSettings={...settings,third:true,rules:{'Round robin':rr,'Knockout':ko}};
  m.reads.length=m.writes.length=0;
  result=await saveTeamFixture(id,1,ruleSettings);
  assert.equal(result.ok,true);assert.equal(result.changed,true);assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[document]);
  assert.deepEqual(result.draft.rules,ruleSettings.rules);assert.deepEqual(m.rows.get(document).teamDraft.rules,ruleSettings.rules);
  const fixture=(await loadFixturePage(id)).draft;
  const [round,knockout]=makeTeamDraftRounds(fixture.format,fixture.rosters,fixture.groups,fixture.qualifiers,fixture.third,fixture.rules);
  assert.deepEqual([round.r.legs,round.r.best,round.r.draw,round.r.points,round.r.win,round.r.tie,round.r.loss],[4,true,true,true,3,1,0]);
  const pair=matches(round.r)[0];assert.equal(validScore(round.r,pair,{a:2,b:2}),true);
  const group=groups(round.r)[0],matchesInGroup=groupMatches(round.r,group,0,{[pair.key]:{a:2,b:2}});
  const rows=standings(round.r,group,matchesInGroup,{[pair.key]:{a:2,b:2}});
  assert.equal(rows.find(v=>v.id===pair.a).points,1);
  assert.deepEqual(knockout.r.stages.map(s=>[s.name,s.legs,s.best]),[['Semi-final',3,false],['Final',7,true],['Third place',2,false]]);
  assert.equal(knockout.r.draw,false);assert.equal(knockout.r.points,false);
  const final=matches(knockout.r).find(m=>knockout.r.stages[m.stage].name==='Final');
  assert.equal(validScore(knockout.r,final,{a:4,b:3}),true);assert.equal(validScore(knockout.r,final,{a:2,b:2}),false);
  assert.equal(await setPublicSchedule(id,true),true);
  m.reads.length=m.writes.length=0;
  const published=await publicRound(id);assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[]);
  assert.equal(published.rounds[0].r.legs,4);assert.equal(published.rounds[0].r.draw,true);assert.equal(published.rounds[0].r.points,true);
  assert.deepEqual(published.stages[1].layout.stages,knockout.r.stages);
  // Legacy clients without the rules field cannot accidentally reset saved rules.
  m.reads.length=m.writes.length=0;
  result=await saveTeamFixture(id,2,{...settings,third:true});
  assert.equal(result.ok,true);assert.equal(result.changed,false);assert.deepEqual(result.draft.rules,ruleSettings.rules);assert.deepEqual(m.writes,[]);
  result=await changeDoublesSchedule(id,2,'start');assert.equal(result.ok,true);assert.deepEqual(result.draft.rules,ruleSettings.rules);
  assert.equal(m.rows.get(document).plan,undefined);
  assert.equal((await saveTeamFixture(id,result.draft.revision,ruleSettings)).ok,false);
});
test('stage rules inherit round legs, survive named final changes, and reject invalid rules',async()=>{
  const rosters=[1,2,3,4,5,6,7,8].map(n=>roster(n,'Doubles')),lineups=rosters.map(r=>snapshotTeamLineup(r)),settings=defaultTeamSettings('Double elimination',lineups,[1]);
  const de={...defaultTeamRoundRule(),legs:3,best:true,stages:{'Winners Quarter-final':{legs:5,best:true},'Grand final':{legs:7,best:true},'Reset final':{legs:2,best:false}}};
  assert.ok(validTeamSettings({...settings,rules:{'Double elimination':de}}));
  const rules=normalizeTeamRoundRules({'Double elimination':de},{...settings,rosters:settings.rosters.slice(0,4),qualifiers:4});
  assert.deepEqual(Object.keys(rules['Double elimination'].stages),['Grand final','Reset final']);
  const [round]=makeTeamDraftRounds('Double elimination',lineups.slice(0,4),1,4,false,rules);
  assert.equal(round.r.stages.find(s=>s.name==='Winners Semi-final').legs,3);
  assert.equal(round.r.stages.find(s=>s.name==='Grand final').legs,7);
  assert.equal(round.r.stages.find(s=>s.name==='Reset final').legs,2);
  for(const invalid of [{...de,legs:0},{...de,legs:100},{...de,draw:true},{...de,points:true},{...de,win:-1},{...de,stages:{Final:{legs:2,best:true}}},{...de,stages:{'Grand final':{legs:2,best:'true'}}}]){
    assert.equal(validTeamSettings({...settings,rules:{'Double elimination':invalid}}),false);
  }
  assert.equal(validTeamSettings({...settings,rules:{'Round robin':defaultTeamRoundRule()}}),false);
  const teams=[1,2,3,4].map(n=>roster(n,'Teams')),m=mock(teams);
  const teamSettings=defaultTeamSettings('Double elimination',teams.map(r=>snapshotTeamLineup(r)),[1]);
  assert.equal((await storeTeamFixture(m.db,id,'admin','Team',start,'Teams',{...teamSettings,rules:{'Double elimination':rules['Double elimination']}})).ok,true);
  assert.equal(m.rows.get('events/'+id).teamDraft.rules['Double elimination'].legs,3);
});

test('both roster types save singles-equivalent round settings, event details and board password securely',async()=>{
 for(const kind of ['Doubles','Teams']){
  const rosters=[1,2,3,4,5,6].map(n=>roster(n,kind)),lineups=rosters.map(r=>snapshotTeamLineup(r)),m=mock(rosters);globalThis.teamFixtureDb=m.db;
  const document='events/'+id,settings=defaultTeamSettings('Both',lineups,[1,3]);
  assert.ok((await storeTeamFixture(m.db,id,'admin','Original','2099-12-24T19:00',kind,settings)).ok);
  const rr={...defaultTeamRoundRule(),legs:4,best:true,game:701,doubleIn:true,draw:true,points:true,win:3,tie:1,loss:0,showOrder:false,averages:false,stats:false,placement:'Shuffle'};
  const ko={...defaultTeamRoundRule(),legs:3,best:false,game:301,auto:false,stageLabels:{'Final':'Championship'},stages:{'Final':{legs:7,best:true}}};
  const edited={...settings,groups:2,qualifiers:4,third:true,rules:{'Round robin':rr,'Knockout':ko},event:{name:'Renamed event',details:'Sample details',season:[10,5,2]}};
  m.reads.length=m.writes.length=0;
  const result=await saveTeamFixture(id,1,edited,'sample-board-password');
  assert.ok(result.ok);assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[document]);
  const stored=m.rows.get(document);
  assert.equal(stored.name,'Renamed event');assert.equal(stored.teamDraft.details,'Sample details');assert.deepEqual(stored.teamDraft.season,[10,5,2]);assert.equal(stored.secret,undefined);assert.equal(stored.plan,undefined);
  assert.equal(typeof stored.teamBoardSecret.hash,'string');assert.equal(typeof stored.teamBoardSecret.salt,'string');assert.ok(!JSON.stringify(stored).includes('sample-board-password'));
  assert.equal(result.draft.boardPasswordSet,true);assert.ok(!JSON.stringify(result.draft).includes(stored.teamBoardSecret.hash));
  assert.equal(await showTeamPassword(id),'sample-board-password');
  const draft=(await loadFixturePage(id)).draft;
  const [round,knockout]=makeTeamDraftRounds(draft.format,draft.rosters,draft.groups,draft.qualifiers,draft.third,draft.rules);
  assert.equal(round.r.game,701);assert.equal(round.r.doubleIn,true);assert.equal(round.r.showOrder,false);assert.equal(round.r.averages,false);assert.equal(round.r.stats,false);assert.equal(round.r.placement,'Shuffle');assert.equal(round.r.points,true);assert.equal(round.r.draw,true);
  assert.equal(knockout.r.game,301);assert.equal(knockout.r.auto,false);assert.equal(knockout.r.placement,'Rank bands');assert.equal(knockout.r.count,4);assert.equal(knockout.r.stages[1].name,'Championship');assert.equal(knockout.r.stages[1].legs,7);assert.equal(knockout.r.stages[1].best,true);
  m.reads.length=m.writes.length=0;assert.equal((await saveTeamFixture(id,2,edited)).changed,false);assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[]);
  assert.equal(await setPublicSchedule(id,true),true);m.reads.length=m.writes.length=0;
  const publicView=await publicRound(id);
  assert.deepEqual(m.reads,[document]);assert.deepEqual(m.writes,[]);assert.equal(publicView.name,'Renamed event');assert.equal(publicView.participantType,kind);
  assert.equal(publicView.rounds[0].r.game,701);assert.equal(publicView.rounds[0].r.doubleIn,true);assert.equal(publicView.rounds[0].r.showOrder,false);assert.equal(publicView.rounds[0].r.averages,false);assert.equal(publicView.stages[1].layout.stages[1].name,'Championship');
  assert.doesNotMatch(JSON.stringify(publicView),/teamBoardSecret|sample-board-password|boardPasswordSet|sealed|hash|salt/);
  // Legacy callers preserve saved rule overrides and event metadata.
  m.reads.length=m.writes.length=0;
  const legacy=await saveTeamFixture(id,2,{...settings,groups:2,qualifiers:4,third:true});
  assert.equal(legacy.changed,false);assert.deepEqual(m.writes,[]);assert.equal(legacy.draft.name,'Renamed event');assert.equal(legacy.draft.boardPasswordSet,true);
  assert.equal((await changeDoublesSchedule(id,2,'start')).ok,kind==='Doubles');
 }
});
test('knockout count keeps unselected reserves, names and game settings validate, no extra records',async()=>{
 const rosters=[1,2,3,4,5,6].map(n=>roster(n,'Teams')),lineups=rosters.map(r=>snapshotTeamLineup(r)),settings=defaultTeamSettings('Knockout',lineups,[1]);
 const rule={...defaultTeamRoundRule(),game:901,doubleIn:true,placement:'Shuffle',stageLabels:{'Final':'Grand final'}};
 const partial={...settings,qualifiers:4,rules:{Knockout:rule}};
 assert.ok(validTeamSettings(partial));
 const [round]=makeTeamDraftRounds('Knockout',lineups,1,4,false,partial.rules);
 assert.equal(round.r.order.length,4);assert.deepEqual(round.r.order,lineups.slice(0,4).map(r=>r.rosterId));assert.equal(round.r.stages.at(-1).name,'Grand final');
 for(const invalid of [{...rule,game:500},{...rule,game:10001},{...rule,doubleIn:'true'},{...rule,showOrder:1},{...rule,placement:'Rank bands'},{...rule,stageLabels:{'Semi-final':' '}},{...rule,stageLabels:{'Quarter-final':'Invalid stage'}}]){
   assert.equal(validTeamSettings({...partial,rules:{Knockout:invalid}}),false);
 }
 const m=mock(rosters);assert.equal((await storeTeamFixture(m.db,id,'admin','Event',start,'Teams',partial)).ok,true);assert.equal(m.rows.get('events/'+id).teamDraft.rosters.length,6);
});
