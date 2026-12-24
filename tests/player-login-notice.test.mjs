import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
registerHooks({resolve(name,ctx,next){
  if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const currentAdmin=()=>globalThis.loginNoticeMock.currentAdmin();export const services=()=>globalThis.loginNoticeMock.services()'};
  if(name==='@/lib/player-login-notice')return next(new URL('../lib/player-login-notice.ts',import.meta.url).href,ctx);
  if(name==='@/lib/player-login')return next(new URL('../lib/player-login.ts',import.meta.url).href,ctx);
  if(name==='./player-login'&&ctx.parentURL?.endsWith('/lib/player-login-notice.ts'))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {acceptLoginNotices,readLoginNotices}=await import('../lib/player-login-notice.ts');
const {GET}=await import('../app/api/player-logins/route.ts');
test('never replay historical sign-ins or repeat a delivered login; a genuinely new sign-in can notify again',()=>{
  const now=Date.now(),since=now-10000,seen=new Map();
  const old={id:'p',name:'Sample One',at:since-1000},fresh={id:'p',name:'Sample One',at:now-1000};
  assert.deepEqual(acceptLoginNotices([old,fresh,fresh,{id:'x',name:'',at:now}],since,seen,now),[fresh]);
  assert.deepEqual(acceptLoginNotices([fresh],since,seen,now),[]);
  const later={...fresh,at:now};assert.deepEqual(acceptLoginNotices([later,fresh],since,seen,now),[later]);
  assert.deepEqual(acceptLoginNotices([{...fresh,at:now-121000}],0,new Map(),now),[]);
});
test('only linked players with a new valid login yield display names, registry IDs and timestamps',()=>{
  const now=Date.now(),doc=(id,row)=>({id,get:key=>row[key]});
  const records=readLoginNotices([doc('p',{authUid:'private',firstName:'Sample',surname:'One',lastLoginAt:now}),doc('q',{firstName:'Not',surname:'Linked',lastLoginAt:now}),doc('r',{authUid:'private',firstName:'Old',lastLoginAt:now-10000})],now-5000);
  assert.deepEqual(records,[{id:'p',name:'Sample One',at:now}]);assert.doesNotMatch(JSON.stringify(records),/private|Not Linked|Old/);
});
test('admin-only recent sign-in feed queries a bounded timestamp window without writes and detaches',async()=>{
  let authorised=false,listener,stopped=false,cutoff;
  globalThis.loginNoticeMock={currentAdmin:async()=>authorised?{exp:Date.now()/1000+100}:null,services:()=>({db:{collection:name=>({where:(field,operator,since)=>{
    assert.deepEqual([name,field,operator],['players','lastLoginAt','>']);cutoff=since;
    return {orderBy:(key,order)=>{assert.deepEqual([key,order],['lastLoginAt','desc']);return {limit:n=>{assert.equal(n,100);return {onSnapshot:fn=>{listener=fn;return ()=>{stopped=true}}}}}}};
  }})}})};
  assert.equal((await GET(new Request('https://example.test'))).status,403);
  assert.equal(listener,undefined);
  authorised=true;
  const now=Date.now(),res=await GET(new Request('https://example.test?since='+String(now-999999))),reader=res.body.getReader();
  assert.ok(cutoff>=now-120000&&cutoff<=Date.now());
  const doc={id:'p',get:k=>({authUid:'private',firstName:'Sample',surname:'Player',lastLoginAt:now}[k])};
  listener({docs:[doc]});
  const text=new TextDecoder().decode((await reader.read()).value);assert.match(text,/Sample Player/);assert.doesNotMatch(text,/private/);
  listener({docs:[doc]});
  const updated={...doc,get:k=>k==='lastLoginAt'?now+1000:doc.get(k)};listener({docs:[updated]});
  assert.match(new TextDecoder().decode((await reader.read()).value),new RegExp(String(now+1000)));
  await reader.cancel();assert.ok(stopped);
});
