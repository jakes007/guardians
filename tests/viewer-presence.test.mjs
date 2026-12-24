import test from 'node:test';
import assert from 'node:assert/strict';
import {countViewers,issueViewerTicket,verifyViewerTicket,viewerBuckets,viewerExpiryMs} from '../lib/viewer-presence-policy.ts';
const key=Buffer.alloc(32,4),now=Date.now(),a='a'.repeat(20)+'-0-1',b='b'.repeat(20)+'-k0';
const x='11111111-1111-4111-8111-111111111111',y='22222222-2222-4222-8222-222222222222',z='33333333-3333-4333-8333-333333333333';
test('public watch tickets authorize only existing permitted scopes and expire',()=>{
  const ticket=issueViewerTicket(['overview',a],key,now);
  assert.ok(verifyViewerTicket(ticket,'overview',key,now));
  assert.ok(verifyViewerTicket(ticket,a,key,now));
  assert.equal(verifyViewerTicket(ticket,b,key,now),false);
  assert.equal(verifyViewerTicket(ticket+'x',a,key,now),false);
  assert.equal(verifyViewerTicket(ticket,a,Buffer.alloc(32,6),now),false);
  assert.equal(verifyViewerTicket(ticket,a,key,now+180001),false);
  assert.equal(verifyViewerTicket(ticket,a,key,now+180001,true),true);
  assert.equal(verifyViewerTicket(ticket,a,key,now+480001,true),false);
});
test('minute buckets deduplicate opaque sessions, use the latest board, and expire abandoned viewers',()=>{
  const counts=countViewers([{[x]:{scope:a,at:now-1000},[y]:{scope:'overview',at:now-2000}},{[x]:{scope:b,at:now-30000},[z]:{scope:a,at:now-viewerExpiryMs}},{fake:{scope:a,at:now}}],now);
  assert.deepEqual(counts,{total:2,byScope:{[a]:1,overview:1}});
  assert.equal(countViewers([{[x]:{scope:a,at:now-1}}],now+viewerExpiryMs).total,0);
  assert.equal(viewerBuckets(now).length,3);
  assert.deepEqual(countViewers([null,undefined],now),{total:0,byScope:{}});
});
