import test from 'node:test';
import assert from 'node:assert/strict';
import {traceCost,traceProjection} from '../lib/cost-trace.ts';

test('operation trace counts attempts and query minima without an extra database read/write',async()=>{
 const events=[],calls=[];
 const sink=e=>events.push(e);
 const value=await traceCost('board.visit.batch',async c=>{
  for(let attempt=0;attempt<2;attempt++){
   c.attempt();c.read(5);calls.push('read');
   c.write(2);calls.push('write');
  }
  c.query(0);c.query(4);c.delete();return {ok:true};
 },sink);
 assert.deepEqual(value,{ok:true});assert.equal(calls.length,4);
 assert.deepEqual(events,[{kind:'firestore',scope:'board.visit.batch',documentReads:10,queryReads:5,writeAttempts:4,deleteAttempts:1,transactionAttempts:2,outcome:'ok'}]);
});
test('telemetry never leaks identifiers and cannot change an authoritative response or mask its error',async()=>{
 let events=[];traceProjection('match-history:secret-event:secret-game','hit',e=>events.push(e));
 traceProjection('unknown-private-id','fallback',e=>events.push(e));
 assert.deepEqual(events,[{kind:'projection',scope:'match-history',outcome:'hit'},{kind:'projection',scope:'other',outcome:'fallback'}]);
 assert.equal(await traceCost('board.live',async c=>{c.read(3);return 42},()=>{throw Error('sink failed')}),42);
 await assert.rejects(traceCost('board.live',async c=>{c.read(3);throw Error('source failed')},e=>events.push(e)),/source failed/);
 assert.equal(events.at(-1).outcome,'error');assert.equal(events.at(-1).documentReads,3);
});

test('tracing is disabled unless explicitly enabled',async t=>{
 const prior=process.env.GUARDIANS_COST_TRACE;delete process.env.GUARDIANS_COST_TRACE;
 const info=t.mock.method(console,'info',()=>{});
 try{await traceCost('board.live',async c=>{c.read(3);return true});traceProjection('watch','hit');assert.equal(info.mock.callCount(),0)}
 finally{if(prior!==undefined)process.env.GUARDIANS_COST_TRACE=prior}
});
