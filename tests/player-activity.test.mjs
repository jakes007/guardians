import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
let calls=[],allowed=true,active=true;
globalThis.activityMocks={
 sameOrigin:async()=>allowed,
 currentPlayer:async()=>active?{sessionIdleExpiresAt:Date.now()+10000}:null,
 clearMemberCookies:async()=>calls.push('clear'),
 recordMemberActivity:async age=>{calls.push(age);return active?{idleExpiresAt:Date.now()+10000}:null}
};
registerHooks({resolve(name,ctx,next){
 if(ctx.parentURL?.endsWith('/app/api/player-activity/route.ts')){
  if(name.endsWith('/member-session-policy'))return {shortCircuit:true,url:new URL('../lib/member-session-policy.ts',import.meta.url).href};
  return {shortCircuit:true,url:'data:text/javascript,export const {sameOrigin,currentPlayer,clearMemberCookies,recordMemberActivity}=globalThis.activityMocks'};
 }
 return next(name,ctx)
}});
const {POST,DELETE}=await import('../app/api/player-activity/route.ts');
const req=ageMs=>new Request('https://example.test/api/player-activity',{method:'POST',body:JSON.stringify({ageMs})});
test('Activity requires same-origin and bounded real activity age, with no invalid write',async()=>{
 allowed=false;assert.equal((await POST(req(0))).status,403);assert.equal((await DELETE()).status,403);allowed=true;
 assert.equal((await POST(req(-1))).status,400);assert.equal((await POST(req(200000))).status,400);assert.deepEqual(calls,[]);
 assert.equal((await POST(req(100))).status,200);assert.deepEqual(calls,[100]);
});
test('Idle check preserves active cookie from another tab, and clears only expired browser cookies',async()=>{
 calls=[];assert.equal((await DELETE()).status,409);assert.deepEqual(calls,[]);
 active=false;assert.equal((await POST(req(0))).status,401);assert.deepEqual(calls,[0,'clear']);
 calls=[];assert.equal((await DELETE()).status,204);assert.deepEqual(calls,['clear']);
});
