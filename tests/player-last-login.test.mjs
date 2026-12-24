import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {formatPlayerLogin,authLoginTime,validLoginTime} from '../lib/player-login.ts';

registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith('/lib/players.ts')&&['./player-login','./member-session-policy'].includes(name))return next(name+'.ts',ctx);
  if(ctx.parentURL?.endsWith('/lib/players.ts')&&['server-only','./guardians'].includes(name))return {shortCircuit:true,url:'data:text/javascript,export const services=()=>globalThis.lastLoginMock'};
  return next(name,ctx);
}});
const {listPlayers,linkVerifiedPlayer}=await import('../lib/players.ts');
const time=Date.parse('2026-12-24T19:13:41Z');
test('format dates and times explicitly in South African local time',()=>{
  assert.equal(formatPlayerLogin(time),'24 Dec 2026 | 21:13 SAST');
  assert.equal(formatPlayerLogin(Date.parse('2026-12-24T23:15:00Z')),'25 Dec 2026 | 01:15 SAST');
  assert.equal(authLoginTime('Thu, 24 Dec 2026 19:13:41 GMT'),time);
  for(const invalid of [null,undefined,'invalid',0,Infinity,NaN])assert.equal(validLoginTime(invalid),false);
});
test('legacy linked accounts use batched Auth metadata only, without Firestore writes',async()=>{
  const data=Array.from({length:102},(_,i)=>({id:'p'+i,authUid:'uid'+i,email:'member'+i+'@example.test'}));
  data.push({id:'stored',authUid:'already-tracked',email:'stored@example.test',lastLoginAt:time},{id:'unlinked',email:'unlinked@example.test',lastLoginAt:time});
  const docs=data.map(({id,...row})=>({id,data:()=>row,get:key=>row[key]}));
  let reads=0;const batches=[];
  globalThis.lastLoginMock={db:{collection:name=>({orderBy:field=>({limit:count=>({get:async()=>{reads++;assert.deepEqual([name,field,count],['players','surname',500]);return {docs}}})})})},auth:{getUsers:async ids=>{
    batches.push(ids.map(v=>v.uid));return {users:ids.filter(v=>v.uid!=='uid101').map(v=>({uid:v.uid,email:v.uid==='uid99'?'wrong@example.test':'member'+v.uid.slice(3)+'@example.test',metadata:{lastSignInTime:new Date(time).toUTCString()}}))};
  }}};
  const rows=await listPlayers();
  assert.equal(reads,1);assert.deepEqual(batches.map(v=>v.length),[100,2]);assert.ok(!batches.flat().includes('already-tracked'));
  assert.equal(rows[0].lastLoginAt,time);assert.equal(rows.find(v=>v.id==='stored').lastLoginAt,time);
  for(const id of ['p99','p101','unlinked'])assert.equal(rows.find(v=>v.id===id).lastLoginAt,undefined);
  assert.ok(!JSON.stringify(rows).includes('uid0'));
  globalThis.lastLoginMock.auth.getUsers=async()=>{throw Error('Unavailable')};
  const degraded=await listPlayers();assert.equal(degraded.length,104);assert.equal(degraded[0].lastLoginAt,undefined);assert.equal(degraded.find(v=>v.id==='stored').lastLoginAt,time);
});
test('verified subsequent sign-ins update only the timestamp; same or older login is a no-op',async()=>{
  const email='member@example.test';
  const rows={players:{emailNormalized:email,authUid:'uid',linkedAt:1,updatedAt:7,lastLoginAt:time-1000},playerEmailIndex:{playerId:'p'},playerAuthIndex:{playerId:'p'}};
  let metadata=time,reads=0;const writes=[];
  const ref=name=>({key:name});
  globalThis.lastLoginMock={auth:{getUser:async()=>({emailVerified:true,email,metadata:{lastSignInTime:new Date(metadata).toUTCString()}})},db:{
    collection:name=>({doc:()=>ref(name)}),
    runTransaction:fn=>fn({get:async r=>{reads++;return {exists:!!rows[r.key],get:k=>rows[r.key]?.[k]}},update:(r,v)=>{writes.push([r.key,v]);Object.assign(rows[r.key],v)},set:(r,v)=>{writes.push([r.key,v]);rows[r.key]=v}})
  }};
  await linkVerifiedPlayer('uid',email,time);
  assert.equal(reads,3);assert.deepEqual(writes,[['players',{lastLoginAt:time}]]);assert.equal(rows.players.updatedAt,7);
  writes.length=0;await linkVerifiedPlayer('uid',email,time);metadata=time-5000;await linkVerifiedPlayer('uid',email,time-5000);assert.deepEqual(writes,[]);
  rows.players.authUid=null;delete rows.playerAuthIndex;metadata=time+1000;
  await linkVerifiedPlayer('uid',email,time+1000);assert.equal(rows.players.lastLoginAt,time+1000);assert.equal(writes.length,2);
  await assert.rejects(linkVerifiedPlayer('uid','wrong@example.test'));
});
