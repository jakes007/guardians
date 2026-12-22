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
