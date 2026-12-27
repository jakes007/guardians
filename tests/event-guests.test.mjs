import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {validPlan,matches,publicSheet} from '../lib/fixtures.ts';
import {newGame,applyCommand,tally} from '../lib/scoring.ts';
const hooks=registerHooks({resolve(name,ctx,next){
  if(name==="server-only")return {shortCircuit:true,url:"data:text/javascript,export{}"};
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const requireAdmin=async()=>({uid:"sample-admin"});export const services=()=>globalThis.guestTestServices'};
  if(name==='@/lib/admin-security')return {shortCircuit:true,url:'data:text/javascript,export const sameOrigin=async()=>true;export const allowAttempt=async()=>true;export const digest=()=>"sample-event"'};
  if(name.startsWith('@/lib/'))return next(new URL('../lib/'+name.slice(6)+'.ts',import.meta.url).href,ctx);
  if(['./fixtures','./event-guests','./scoring','./cost-trace','./live-change-policy'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {parseGuestNames,validGuestNames,initialFixturePlan}=await import('../lib/event-guests.ts');
const {syncGuestRegistry}=await import('../lib/guest-registry.ts');
const {createFixtures,guestRoster}=await import('../app/admin/control-actions.ts');
const {clubResults}=await import('../lib/club-results.ts');
hooks.deregister();
const a='guest-11111111-1111-4111-8111-111111111111',b='guest-22222222-2222-4222-8222-222222222222',c='guest-33333333-3333-4333-8333-333333333333',reg='44444444-4444-4444-8444-444444444444';
const guests={[a]:'Sample De Vos',[b]:'Sample Van Wyk'};
test('bulk guest names preserve compound surnames and reject duplicate, invalid and oversized batches',()=>{
  assert.deepEqual(parseGuestNames('  Sample  De Vos\r\n\nSample Van Wyk ',[],2),{names:['Sample De Vos','Sample Van Wyk'],error:''});
  assert.match(parseGuestNames('Jane Smith\njane smith',[],3).error,/already selected|twice/);
  assert.match(parseGuestNames('Sample de vos',['Sample De Vos'],3).error,/already selected/);
  assert.match(parseGuestNames('One\nTwo',[],1).error,/64/);
  assert.match(parseGuestNames('x'.repeat(81),[],1).error,/80/);
  assert.ok(validGuestNames(guests));assert.ok(!validGuestNames({notAGuest:'Sample'}));assert.ok(!validGuestNames({[a]:'A\nB'}));
});
test('guest-only and mixed fixture plans work in all formats, with guest names in public and scoring records',()=>{
  for(const format of ['Round robin','Knockout','Double elimination','Both']){
    for(const ids of [[],[reg]]){
      const p=initialFixturePlan('Sample event',format,ids,guests,[1,2,3]);assert.ok(validPlan(p,ids));assert.deepEqual(p.guests,guests);
      assert.deepEqual(p.rounds.map(r=>r.kind),format==='Both'?['Round robin','Knockout']:[format]);
      for(const r of p.rounds){assert.deepEqual(r.order,[...ids,a,b]);const pair=matches(r)[0];const sheet=publicSheet(r,{...guests,[reg]:'Registered player'},{},{},{});assert.match(JSON.stringify(sheet),/Sample De Vos/);assert.doesNotMatch(JSON.stringify(sheet),/guest-11111111/);
        let game=newGame();game=applyCommand(game,{type:'visit',index:0,value:180,darts:0},r,pair);assert.equal(tally(game,r,pair).rows[0].value,180);
      }
    }
  }
  const p=initialFixturePlan('Sample event','Round robin',[reg],guests,[1]);
  const results=Object.fromEntries(matches(p.rounds[0]).map(m=>[m.key,{a:1,b:0}]));
  const records=clubResults([{name:p.name,start:'2026-12-23T19:00',plan:p,history:{0:{finished:true,manual:{},results}}}],{[reg]:'Registered player'});
  assert.match(JSON.stringify(records.results),/Sample De Vos/);
  assert.deepEqual(records.rankings[0].rows.map(r=>r.name),['Registered player']);
});
function mock(initial={}){
  const docs=new Map(Object.entries(initial)),reads=[],writes=[];
  const ref=path=>({path,id:path.split('/').at(-1)});
  const snap=r=>({id:r.id,exists:docs.has(r.path),get:key=>docs.get(r.path)?.[key]});
  const tx={
    get:async r=>{reads.push(r.path);return snap(r)},
    getAll:async (...refs)=>{reads.push(...refs.map(r=>r.path));return refs.map(snap)},
    create:(r,v)=>{writes.push(r.path);docs.set(r.path,v)}
  };
  const db={doc:ref,collection:collection=>({doc:id=>ref(collection+'/'+id),orderBy:()=>({select:()=>({get:async()=>({docs:[...docs.keys()].filter(p=>p.startsWith(collection+'/')).map(p=>snap(ref(p)))})})})}),runTransaction:fn=>fn(tx)};
  return {db,tx,docs,reads,writes};
}
test('guest-only fixture creation validates the roster and stores guest snapshots atomically without player reads',async()=>{
  const m=mock({['guestPlayers/'+a]:{name:guests[a]}});globalThis.guestTestServices={db:m.db};
  assert.equal(await createFixtures('Guest night','2026-12-23T19:00','Both',[],[1],guests),'sample-event');
  assert.deepEqual(m.reads,['events/sample-event','guestPlayers/'+a,'guestPlayers/'+b]);
  assert.deepEqual(m.writes,['guestPlayers/'+b,'events/sample-event']);
  const event=m.docs.get('events/sample-event');assert.deepEqual(event.ids,[]);assert.deepEqual(event.plan.guests,guests);assert.equal(event.guestRegistrySynced,true);
  assert.deepEqual((await guestRoster()).map(p=>p.id),[a,b]);
  assert.equal(await createFixtures('Guest night','2026-12-23T19:00','Both',[],[1],guests),false);
  assert.equal(m.writes.length,2);
});
test('only new guest entries require registry reads or writes; existing guests are not rewritten',async()=>{
  const m=mock({['guestPlayers/'+a]:{name:guests[a]},['guestPlayers/'+b]:{name:guests[b]}});
  assert.equal(await syncGuestRegistry(m.tx,m.db,guests,guests),true);assert.deepEqual(m.reads,[]);assert.deepEqual(m.writes,[]);
  assert.equal(await syncGuestRegistry(m.tx,m.db,{...guests,[c]:'New Guest'},guests),true);
  assert.deepEqual(m.reads,['guestPlayers/'+c]);assert.deepEqual(m.writes,['guestPlayers/'+c]);
  assert.equal(await syncGuestRegistry(m.tx,m.db,{[a]:'Different name'}),false);assert.deepEqual(m.writes,['guestPlayers/'+c]);
});

test('direct double elimination creation uses the same transaction and read/write count as knockout',async()=>{
  for(const format of ['Knockout','Double elimination','Both']){
    const m=mock({['players/'+reg]:{firstName:'Sample',surname:'Player'},['guestPlayers/'+a]:{name:guests[a]}});globalThis.guestTestServices={db:m.db};
    assert.equal(await createFixtures('Competition','2026-12-23T19:00',format,[reg],[1],guests),'sample-event');
    assert.deepEqual(m.reads,['events/sample-event','players/'+reg,'guestPlayers/'+a,'guestPlayers/'+b]);
    assert.deepEqual(m.writes,['guestPlayers/'+b,'events/sample-event']);
    const event=m.docs.get('events/sample-event');assert.equal(event.format,format==='Both'?'Round robin | Knockout':format);
    assert.deepEqual(event.plan.rounds.map(r=>r.kind),format==='Both'?['Round robin','Knockout']:[format]);
    if(format==='Double elimination'){
      const r=event.plan.rounds[0];assert.equal(r.auto,true);assert.equal(r.stages.at(-2).name,'Grand final');assert.equal(r.stages.at(-1).name,'Reset final');assert.ok(r.stages[0].name.startsWith('Winners '));assert.ok(r.stages[1].name.startsWith('Winners '));
    }
  }
  const m=mock();globalThis.guestTestServices={db:m.db};assert.equal(await createFixtures('Competition','2026-12-23T19:00','Team games',[],[1],guests),false);assert.deepEqual(m.reads,[]);assert.deepEqual(m.writes,[]);
});
