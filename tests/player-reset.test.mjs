import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith('/lib/players.ts')&&['./player-login','./member-session-policy'].includes(name))return next(name+'.ts',ctx);
  if(ctx.parentURL?.endsWith('/lib/players.ts') && ['server-only','./guardians'].includes(name)){
    return {shortCircuit:true,url:'data:text/javascript,export const services=()=>globalThis.playerResetMock'};
  }
  return next(name,ctx);
}});
const {unlinkPlayer}=await import('../lib/players.ts');
const email='member@example.test';
function setup(linked=true){
  const rows={players:{emailNormalized:email,authUid:linked?'uid':null,balance:450,lastLoginAt:123456789},playerEmailIndex:{playerId:'p'}};
  if(linked)rows.playerAuthIndex={playerId:'p'};
  const get=async key=>({exists:!!rows[key],get:field=>rows[key]?.[field]});
  const deleted=[];
  const auth={getUserByEmail:async()=>({uid:'uid'}),deleteUser:async uid=>deleted.push(uid)};
  globalThis.playerResetMock={auth,db:{
    collection:key=>({doc:()=>({key,get:()=>get(key)})}),
    runTransaction:fn=>fn({get:ref=>get(ref.key),delete:ref=>delete rows[ref.key],update:(ref,v)=>Object.assign(rows[ref.key],v)})
  }};
  return {rows,deleted,auth};
}
for(const linked of [true,false])test('Reset Guardians identity, linked='+linked,async()=>{
  const {rows,deleted}=setup(linked);
  await unlinkPlayer('p',email);
  assert.deepEqual(deleted,['uid']);
  assert.equal(rows.players.balance,450);
  assert.equal(rows.players.authUid,null);
  assert.equal(rows.players.lastLoginAt,null);
  assert.equal(rows.players.resetUid,null);
  assert.equal(rows.playerAuthIndex,undefined);
  assert.equal(rows.playerEmailIndex.playerId,'p');
});
test('Block admin and mismatched ownership',async()=>{
  const {rows,deleted}=setup();
  rows.admins={active:true};
  await assert.rejects(unlinkPlayer('p',email));
  delete rows.admins;
  rows.playerAuthIndex.playerId='other';
  await assert.rejects(unlinkPlayer('p',email));
  await assert.rejects(unlinkPlayer('p','changed@example.test'));
  assert.deepEqual(deleted,[]);
});
test('Interrupted reset stays blocked and can be retried',async()=>{
  const {rows,auth}=setup();
  auth.deleteUser=async()=>{throw Error('offline')};
  await assert.rejects(unlinkPlayer('p',email));
  assert.equal(rows.players.resetUid,'uid');
  assert.equal(rows.players.authUid,null);
  auth.deleteUser=async()=>{};
  await unlinkPlayer('p',email);
  assert.equal(rows.players.resetUid,null);
});
