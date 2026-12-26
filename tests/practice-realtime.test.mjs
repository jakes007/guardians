import test from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';import {createHash} from 'node:crypto';
const rows=new Map();let version=0,conflict=false;
globalThis.rtPracticeMocks={digest:v=>createHash('sha256').update(v).digest('hex'),privateRealtimeResponse:async(p,method='GET',data,query,headers={})=>{
 const old=rows.get(p),etag=String(old?.version??0);
 if(method==='GET')return new Response(JSON.stringify(old?.data??null),{headers:{etag}});
 if(conflict){conflict=false;return new Response(null,{status:412})}
 if(headers['If-Match']!==etag)return new Response(null,{status:412});
 if(method==='DELETE')rows.delete(p);else rows.set(p,{data:structuredClone(data),version:++version});
 return new Response('null');
}};
const hook=registerHooks({resolve(name,ctx,next){
 if(name==='./viewer-presence'||name==='./admin-security')return {shortCircuit:true,url:'data:text/javascript,export const {digest,privateRealtimeResponse}=globalThis.rtPracticeMocks'};
 if(name.startsWith('.')&&!name.endsWith('.ts')&&ctx.parentURL?.endsWith('.ts'))return next(name+'.ts',ctx);return next(name,ctx)
}});
const {createRealtimeRoom,realtimeRoomAction}=await import('../lib/practice-realtime.ts');hook.deregister();
test('new private practice room preserves target, rejects invalid token and concurrent duplicate finishes',async()=>{
 rows.clear();const created=await createRealtimeRoom(193,async()=>false);assert.equal(created.backend,'realtime');
 const {code,token}=created;conflict=true;const joined=await realtimeRoomAction('join',code);assert.equal(joined.board,2);
 assert.equal((await realtimeRoomAction('read',code,'wrong')).error,'Room closed.');
 assert.equal((await realtimeRoomAction('read',code,token)).target,193);
 const visits=[{points:100,darts:3},{points:53,darts:3},{points:40,darts:1}];
 const results=await Promise.all([realtimeRoomAction('finish',code,token,193,visits),realtimeRoomAction('finish',code,joined.token,193,visits)]);
 assert(results.every(r=>r.target===204));assert.equal(results[1].wins.reduce((a,b)=>a+b,0),1);
 assert.deepEqual(await realtimeRoomAction('leave',code,token),{left:true});assert.equal(await realtimeRoomAction('read',code,token),null);
});
