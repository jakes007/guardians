import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
let admin=false,listener,closed=false;
globalThis.links={
  currentAdmin:async()=>admin?{exp:Date.now()/1000+100}:null,
  services:()=>({db:{collection:name=>({where:(field,op,value)=>{
    assert.deepEqual([name,field,op,value],['players','linkedAt','>',0]);
    return {onSnapshot:fn=>{listener=fn;return ()=>{closed=true}}};
  }})}})
};
registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/player-login-notice')return next(new URL('../lib/player-login-notice.ts',import.meta.url).href,ctx);
  if(name==='./player-login'&&ctx.parentURL?.endsWith('/lib/player-login-notice.ts'))return next(name+'.ts',ctx);
  if(name==='@/lib/player-login')return next(new URL('../lib/player-login.ts',import.meta.url).href,ctx);
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const {currentAdmin,services}=globalThis.links'};
  return next(name,ctx);
}});
const {GET}=await import('../app/api/player-links/route.ts');
test('Only administrators can subscribe to player link changes',async()=>{
  const response=await GET(new Request('https://example.test'));
  assert.equal(response.status,403);
  assert.equal(listener,undefined);
});
test('Link and unlink emit only player IDs, then stop listening on disconnect',async()=>{
  admin=true;
  const response=await GET(new Request('https://example.test'));
  const reader=response.body.getReader();
  for(const ids of [[],['p'],[]]){
    listener({docs:ids.map(id=>({id,get:()=> 'private-uid'}))});
    assert.equal(new TextDecoder().decode((await reader.read()).value),'retry: 1000\ndata: '+JSON.stringify(ids)+'\n\n');
  }
  await reader.cancel();
  assert.equal(closed,true);
});

test('admin stream reports last login without ever sending auth identifiers',async()=>{
  admin=true;
  const response=await GET(new Request('https://example.test')),reader=response.body.getReader();
  const lastLoginAt=Date.parse('2026-12-24T19:13:41Z');
  listener({docs:[{id:'linked-player',get:k=>({authUid:'private-uid',lastLoginAt}[k])},{id:'unlinked-player',get:k=>({lastLoginAt}[k])}]});
  const first=new TextDecoder().decode((await reader.read()).value),second=new TextDecoder().decode((await reader.read()).value);
  assert.equal(first,'retry: 1000\ndata: ["linked-player"]\n\n');
  assert.equal(second,'event: login\ndata: '+JSON.stringify({'linked-player':lastLoginAt})+'\n\n');
  assert.doesNotMatch(first+second,/private-uid|unlinked-player/);
  await reader.cancel();
});

test('player registry reuses the link listener for fresh named login notifications only',async()=>{
  admin=true;
  const response=await GET(new Request('https://example.test')),reader=response.body.getReader();
  const at=Date.now(),doc={id:'player1',get:k=>({authUid:'private-uid',lastLoginAt:at,firstName:'Sample',surname:'Player'}[k])};
  listener({docs:[doc]});
  const decoder=new TextDecoder();
  assert.match(decoder.decode((await reader.read()).value),/player1/);
  assert.match(decoder.decode((await reader.read()).value),/event: login/);
  const toast=decoder.decode((await reader.read()).value);
  assert.match(toast,/event: login-notice/);assert.match(toast,/Sample Player/);assert.doesNotMatch(toast,/private-uid/);
  // A repeated snapshot, such as a profile edit, does not repeat the toast.
  listener({docs:[doc]});await reader.read();await reader.read();
  listener({docs:[]});assert.equal(decoder.decode((await reader.read()).value),'retry: 1000\ndata: []\n\n');
  await reader.cancel();
});
