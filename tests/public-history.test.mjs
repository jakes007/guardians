import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRound} from '../lib/fixtures.ts';

registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>globalThis.testServices'};
  if(ctx.parentURL?.endsWith('live-boards.ts')&&['./fixtures','./scoring'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {publicRound}=await import('../lib/live-boards.ts');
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
  assert.deepEqual(first.stages,[{index:0,kind:'Round robin'},{index:1,kind:'Round robin'},{index:2,kind:'Knockout'}]);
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
