import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

let listener, stopped=false, linked=true;
const hash='a'.repeat(64),now=Date.now();
const grant={hash,createdAt:now,lastActiveAt:now,touchedAt:now,expiresAt:now+7200000};
const row=(sessions=[grant],playerId='player')=>({get:key=>key==='sessions'?sessions:playerId});
globalThis.sessionMocks={
  cookies:async()=>({get:()=>({value:'demo'})}),
  digest:()=> 'hash',
  currentPlayer:async()=>linked?{uid:'uid',playerId:'player',sessionHash:hash,sessionIdleExpiresAt:now+1800000,sessionExpiresAt:now+7200000}:null,
  services:()=>({
    auth:{verifySessionCookie:async()=>({exp:Date.now()/1000+4000})},
    db:{doc:path=>{
      assert.equal(path,'playerAuthIndex/hash');
      return {onSnapshot:fn=>{listener=fn;return ()=>{stopped=true}}};
    }}
  })
};
registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith('/app/api/player-session/route.ts')){
    if(name.endsWith('/member-session-policy'))return {shortCircuit:true,url:new URL('../lib/member-session-policy.ts',import.meta.url).href};
    return {shortCircuit:true,url:'data:text/javascript,export const {cookies,digest,currentPlayer,services,memberCookieName}=globalThis.sessionMocks'};
  }
  return next(name,ctx);
}});
const {GET}=await import('../app/api/player-session/route.ts');
test('An open session ends on removal of the link and no private fields are sent',async()=>{
  const res=await GET(new Request('https://example.test/'));
  const reader=res.body.getReader();
  listener(row());
  assert.equal(new TextDecoder().decode((await reader.read()).value),'data: active\n\n');
  listener(row([],undefined));
  assert.equal(new TextDecoder().decode((await reader.read()).value),'data: ended\n\n');
  assert.equal(stopped,true);
  assert.equal((await reader.read()).done,true);
});
test('Eviction of only this device immediately ends its stream',async()=>{
  const res=await GET(new Request('https://example.test/'));const reader=res.body.getReader();
  listener(row([{...grant,hash:'b'.repeat(64)}]));
  assert.equal(new TextDecoder().decode((await reader.read()).value),'data: ended\n\n');assert.equal((await reader.read()).done,true);
});
test('Closing the dashboard detaches the listener',async()=>{
  stopped=false;
  const res=await GET(new Request('https://example.test/'));
  await res.body.cancel();
  assert.equal(stopped,true);
});
test('A returning device with revoked access gets an immediate exit signal',async()=>{
  linked=false;
  const res=await GET(new Request('https://example.test/'));
  assert.equal(await res.text(),'data: ended\n\n');
});
