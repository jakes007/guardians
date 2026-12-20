import test from 'node:test';
import assert from 'node:assert/strict';
import {liveRound,record} from '../app/board/connection.ts';

test('a stalled board read times out and the next read can complete',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({revision:4}));
  fetch.mock.mockImplementationOnce((url,{signal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason));
  }));
  const stalled=liveRound('event',3);
  t.mock.timers.tick(9000);
  await assert.rejects(stalled,{name:'AbortError'});
  assert.deepEqual(await liveRound('event',3),{revision:4});
});

test('a failed acknowledgement never replays a score automatically',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}));
  const visit={type:'visit',value:60,index:0,darts:0};
  await assert.rejects(record('event',0,'0-0','match',5,visit));
  assert.equal(fetch.mock.callCount(),1);
  const [path,options]=fetch.mock.calls[0].arguments;
  assert.equal(path,'/api/board');
  assert.deepEqual(JSON.parse(options.body),['record','event',0,'0-0','match',5,visit]);
});
