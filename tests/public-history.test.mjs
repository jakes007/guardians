import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRound} from '../lib/fixtures.ts';

registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>globalThis.testServices'};
  if(ctx.parentURL?.endsWith('live-boards.ts')&&['./fixtures','./scoring'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {publicRound,spectatorFeed}=await import('../lib/live-boards.ts');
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
  const event={...row('name-test',{plan,active:0,start:'2026-12-23',secret:{salt:'secret-salt'}}),ref:{collection:name=>name==='rounds'?{doc:()=>({get:async()=>round})}:{select:()=>({get:async()=>({docs:[station]})})}}};
  globalThis.testServices={db:{collection:()=>({where:()=>({select:()=>({get:async()=>({docs:[event]})})})}),doc:id=>id.split('/').at(-1),getAll:async(...args)=>{reads++;assert.deepEqual(args.pop(),{fieldMask:['firstName','surname']});return args.map(id=>row(id,profiles[id]))}}};
  for(let i=0;i<2;i++){
    const [feed]=await spectatorFeed();
    const b=feed.boards[0];
    assert.deepEqual(b.players,['Sample De Vos','Anne Marie Van der Merwe']);
    assert.deepEqual(b.playerNames,[{firstName:'Sample',surname:'De Vos'},{firstName:'Anne Marie',surname:'Van der Merwe'}]);
    assert.doesNotMatch(JSON.stringify(feed),/private-email|secret-token|secret-salt|registry-/);
  }
  assert.equal(reads,1);
});
