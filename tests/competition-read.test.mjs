import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {makeRound,matches} from '../lib/fixtures.ts';
test('cold competition view reads just one event and reuses guest match totals; club skips guest-only logs',async t=>{
  const guestA='guest-11111111-1111-4111-8111-111111111111',guestB='guest-22222222-2222-4222-8222-222222222222';
  const registered='1'.repeat(36),A='a'.repeat(64),B='b'.repeat(64);
  const events=[{id:A,ids:[guestA,guestB],stats:true},{id:B,ids:[registered,guestA],stats:false}];
  let catalogReads=0;const roundReads=[],logReads=[],playerReads=[];
  const docs=events.map((o,i)=>{
    const round=makeRound(o.ids);round.stats=o.stats;
    const data={name:'Sample '+i,start:'2026-12-'+(23-i)+'T19:00',status:'Round complete',revision:1,plan:{rounds:[round],guests:{[guestA]:'Sample Guest A',[guestB]:'Sample Guest B'},excluded:[],season:[]}};
    const rowData={started:123+i,finished:456,manual:{},results:Object.fromEntries(matches(round).map(m=>[m.key,{a:1,b:0}]))};
    const row={id:'0',get:k=>rowData[k]};
    return {id:o.id,updateTime:{seconds:1,nanoseconds:0},get:k=>data[k],ref:{collection:name=>({select:()=>({get:async()=>{roundReads.push(o.id);return {docs:[row]}}}),doc:id=>({id,path:o.id+'/'+name+'/'+id})})}};
  });
  globalThis.testDb={collection:name=>({where:()=>({select:()=>({get:async()=>{catalogReads++;return {docs}}})}),doc:id=>({id,path:name+'/'+id})}),
    getAll:async(...args)=>args.slice(0,-1).map(({id,path})=>{
      if(path.includes('/games/')){logReads.push(path);return {id,exists:true,get:k=>k==='legs'?[{starter:0,visits:[180,60,180,60,141],checkout:3}]:null}}
      playerReads.push(path);return {id,exists:true,get:k=>k==='firstName'?'Registered':'Player'};
    })};
  const hook=registerHooks({resolve(path,ctx,next){
    if(path==='server-only'||path==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>({db:globalThis.testDb})'};
    if(path.startsWith('@/lib/'))return next('../../lib/'+path.slice(6)+'.ts',ctx);
    return next(['./fixtures','./scoring','./club-results','./stored-match-totals'].includes(path)?path+'.ts':path,ctx);
  }});
  t.after(()=>{hook.deregister();delete globalThis.testDb});
  const {competitionRecords,records}=await import('../app/records/data.ts');
  const first=await competitionRecords('2026',A);
  assert.equal(first.competition.events.length,2);
  assert.deepEqual(roundReads,[A]);assert.equal(logReads.length,1);assert.equal(playerReads.length,0);
  assert.equal(first.competition.selected.overall[0].rows.length,2);
  assert.ok(first.competition.selected.overall[0].rows.every(row=>row.guest));
  await competitionRecords('2026',A);assert.deepEqual(roundReads,[A]);assert.equal(logReads.length,1);assert.equal(catalogReads,1);
  const second=await competitionRecords('2026',B);
  assert.deepEqual(roundReads,[A,B]);assert.equal(logReads.length,2);assert.equal(playerReads.length,1);assert.equal(second.competition.selected.rounds[0].tables[0].rows.length,2);
  const annual=await records('2026',true);assert.deepEqual(annual.rankings,[]);assert.equal(logReads.length,2);
});
