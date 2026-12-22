import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

let listener, stopped=false, linked=true;
globalThis.sessionMocks={
  cookies:async()=>({get:()=>({value:'demo'})}),
  digest:()=> 'hash',
  currentPlayer:async()=>linked?{uid:'uid',playerId:'player'}:null,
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
    return {shortCircuit:true,url:'data:text/javascript,export const {cookies,digest,currentPlayer,services,memberCookieName}=globalThis.sessionMocks'};
  }
  return next(name,ctx);
}});
const {GET}=await import('../app/api/player-session/route.ts');
test('An open session ends on removal of the link and no private fields are sent',async()=>{
  const res=await GET(new Request('https://example.test/'));
  const reader=res.body.getReader();
  listener({get:()=> 'player'});
  assert.equal(new TextDecoder().decode((await reader.read()).value),'data: active\n\n');
  listener({get:()=>undefined});
  assert.equal(new TextDecoder().decode((await reader.read()).value),'data: ended\n\n');
  assert.equal(stopped,true);
  assert.equal((await reader.read()).done,true);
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
