import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRound} from '../lib/fixtures.ts';

registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>globalThis.testServices'};
  if(ctx.parentURL?.includes('/lib/')&&['./fixtures','./scoring','./match-stats','./team-fixtures','./team-rosters','./event-guests','./public-visibility'].includes(name))return next(name+'.ts',ctx);
  if(ctx.parentURL?.endsWith('match-stats.ts')&&name==='./scoring')return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {publicRound,spectatorFeed,boardFeed,publicMatchHistory,roundPrefix}=await import('../lib/live-boards.ts');
test('Public event retains completed rounds, skips drafts and reuses history until revision changes',async()=>{
  const order=['privateA','privateB'];
  const plan={name:'Test',guests:{privateA:'Alpha',privateB:'Bravo'},rounds:[makeRound(order),makeRound(order),makeRound(order,'Knockout')]};
  const meta={status:'Live',revision:1,active:2,plan};
  const row=(id,obj)=>({id,get:k=>obj[k],exists:true});
  const live={started:22,claims:{k0:{board:3,token:'secret'}}};
  const docs=[row('0',{started:11,finished:12,results:{'0-0':{a:1,b:0}}}),row('2',live)];
  let archives=0,singles=0;
  const rounds={select:()=>({get:async()=>{archives++;return {docs}}}),doc:id=>({get:async()=>{singles++;return docs.find(d=>d.id===id)}})};
  const ref={get:async()=>row('event',meta),collection:()=>rounds};
  globalThis.testServices={db:{doc:()=>ref}};
  const first=await publicRound('event');
  assert.deepEqual(first.rounds.map(r=>r.index),[0,2]);
  assert.deepEqual(first.stages.map(({index,kind})=>({index,kind})),[{index:0,kind:'Round robin'},{index:1,kind:'Round robin'},{index:2,kind:'Knockout'}]);
  assert.equal(first.stages[1].layout.places,2);
  assert.doesNotMatch(JSON.stringify(first.stages),/Alpha|Bravo|private|order|claims|results/);
  assert.equal(first.active,first.rounds[1].roundId);
  assert.doesNotMatch(JSON.stringify(first),/secret|private/);
  live.claims.k0.board=2;
  assert.equal((await publicRound('event')).rounds[1].claims.k0.board,2);
  assert.equal(archives,1);
  assert.equal(singles,1);
  live.finished=23;meta.active=-1;meta.revision++;meta.status='Round complete';
  const past=await publicRound('event');
  assert.equal(past.active,undefined);
  assert.ok(past.rounds.every(v=>v.complete&&!Object.keys(v.claims).length));
  assert.equal(archives,2);
  meta.status='Draft';
  assert.equal(await publicRound('event'),null);
});

test('public watch feed retains registered first names and whole surnames, including cached names',async()=>{
  const ids=['registry-a','registry-b'],r=makeRound(ids),plan={name:'Name test',guests:{},boards:[1],rounds:[r]};
  const row=(id,obj)=>({id,get:k=>obj[k],exists:true});
  const profiles={
    'registry-a':{firstName:'Sample',surname:'De Vos',email:'private-email'},
    'registry-b':{firstName:'Anne Marie',surname:'Van der Merwe',email:'private-email'}
  };
  let reads=0;
  const round=row('0',{started:42,claims:{'0-0':{board:1,token:'secret-token'}}});
  const station=row('1',{seen:Date.now(),expires:Date.now()+60000,salt:'secret-salt'});
  const meta={plan,active:0,start:'2026-12-23',secret:{salt:'secret-salt'}};
  const event={...row('name-test',meta),ref:{collection:name=>name==='rounds'?{doc:()=>({get:async()=>round})}:{select:()=>({get:async()=>({docs:[station]})})}}};
  globalThis.testServices={db:{collection:()=>({where:()=>({select:()=>({get:async()=>({docs:[event]})})})}),doc:id=>id.split('/').at(-1),getAll:async(...args)=>{reads++;assert.deepEqual(args.pop(),{fieldMask:['firstName','surname']});return args.map(id=>row(id,profiles[id]))}}};
  for(let i=0;i<2;i++){
    const [feed]=await spectatorFeed();
    const b=feed.boards[0];
    assert.deepEqual(b.players,['Sample De Vos','Anne Marie Van der Merwe']);
    assert.deepEqual(b.playerNames,[{firstName:'Sample',surname:'De Vos'},{firstName:'Anne Marie',surname:'Van der Merwe'}]);
    assert.doesNotMatch(JSON.stringify(feed),/private-email|secret-token|secret-salt|registry-/);
  }
  assert.equal(reads,1);
  meta.publicHidden=true;assert.deepEqual(await spectatorFeed(),[]);assert.equal((await boardFeed(true))[0].boards[0].players[0],'Sample De Vos');assert.equal(reads,1);
});

test('on-demand public match history reads no game log for the first leg and only one later',async()=>{
  const {newGame,applyCommand,tally}=await import('../lib/scoring.ts');
  const {combineFrames,frameAverage}=await import('../lib/match-stats.ts');
  const {matches}=await import('../lib/fixtures.ts');
  const id='a'.repeat(64),index=0,started=123,r={...makeRound(['a','b']),game:101,legs:2,best:false};
  const m=matches(r)[0],gameId=roundPrefix(id,index,started)+m.key;
  const plan={name:'Sample',guests:{a:'Sample A',b:'Sample B'},rounds:[r]};
  const meta={status:'Live',active:index,plan};let logReads=0;
  let game=newGame(),legs=[],result=null,privateLog=true;
  const visit=(value,darts=0)=>{game=applyCommand(game,{type:'visit',index:game.visits.length,value,darts},r,m)};
  const row=()=>({exists:true,get:k=>({started,claims:result?{}:{[m.key]:{board:1,token:'secret-token',game}},results:result?{[m.key]:result}:{},manual:{}}[k])});
  const ref={get:async()=>({exists:true,get:k=>meta[k]}),collection:n=>({doc:()=>n==='rounds'?{get:async()=>row()}:{get:async()=>{logReads++;return {exists:privateLog,get:k=>k==='legs'?legs:undefined}}}})};
  globalThis.testServices={db:{doc:()=>ref}};
  const first=await publicMatchHistory(id,index,gameId);assert.deepEqual(first.frames,[]);assert.equal(logReads,0);
  visit(60);visit(20);visit(41,2);legs.push({starter:game.starter,visits:game.visits,checkout:game.checkout});game=applyCommand(game,{type:'next'},r,m);
  visit(60);visit(101,3);
  const second=await publicMatchHistory(id,index,gameId);assert.equal(logReads,1);assert.equal(second.prior,1);assert.equal(second.frames[0].points[0],101);assert.equal(frameAverage(second.frames[0],0),60.6);
  const score=tally(game,r,m);legs.push({starter:game.starter,visits:game.visits,checkout:game.checkout});
  result={a:score.legs[0],b:score.legs[1],avgA:score.averages[0],avgB:score.averages[1]};
  const final=await publicMatchHistory(id,index,gameId);assert.equal(logReads,2);assert.equal(final.completed,true);assert.equal(final.frames.length,2);
  const combined=combineFrames(final.frames);assert.deepEqual(combined.darts,[8,6]);assert.deepEqual(combined.points,[202,80]);assert.equal(frameAverage(combined,0),75.75);assert.equal(combined.tons[0],1);assert.equal(combined.highest[0],101);
  assert.doesNotMatch(JSON.stringify(final),/secret-token|actions/);
  meta.publicHidden=true;assert.equal(await publicMatchHistory(id,index,gameId),null);assert.equal(logReads,2);meta.publicHidden=false;
  privateLog=false;const manual=await publicMatchHistory(id,index,gameId);assert.equal(manual.frames,null);assert.deepEqual(manual.averages,[75.75,40]);
  meta.status='Draft';const blocked=await publicMatchHistory(id,index,gameId);assert.equal(blocked,null);assert.equal(logReads,3);
});
