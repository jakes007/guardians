import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseMemberCookie,memberSessionLifetimeMs} from '../lib/member-session-policy.ts';
let previous,linked,verified=true;
globalThis.memberMocks={
 headers:async()=>({get:()=>null}),cookies:async()=>({get:()=>previous?{value:previous}:undefined}),Timestamp:{fromMillis:v=>v},
 isAdmin:async()=>false,memberCookieName:'member',
 services:()=>({auth:{verifyIdToken:async()=>({uid:'test-uid',email:'member@example.test',email_verified:verified,firebase:{sign_in_provider:'password'},auth_time:Math.floor(Date.now()/1000)}),createSessionCookie:async()=> 'firebase-test-token'}}),
 linkVerifiedPlayer:async(...args)=>{linked=args}
};
registerHooks({resolve(name,ctx,next){
 if(ctx.parentURL?.endsWith('/lib/admin-security.ts')){
  if(name==='./member-session-policy'||name==='./cost-trace')return next(name+'.ts',ctx);
  if(['server-only','next/headers','firebase-admin/firestore','./guardians','./players'].includes(name))return {shortCircuit:true,url:'data:text/javascript,export const {headers,cookies,Timestamp,isAdmin,memberCookieName,services,linkVerifiedPlayer}=globalThis.memberMocks'};
 }
 return next(name,ctx);
}});
const {createMemberSession}=await import('../lib/admin-security.ts');
const digest=v=>createHash('sha256').update(v).digest('hex');
test('Verified sign in binds a unique cookie to the existing member link transaction',async()=>{
 const first=await createMemberSession('id');assert.equal(parseMemberCookie(first).token,'firebase-test-token');
 assert.equal(linked[0],'test-uid');assert.equal(linked[1],'member@example.test');assert.equal(linked[3].grant.hash,digest(first));
 assert.equal(linked[3].grant.expiresAt-linked[3].grant.createdAt,memberSessionLifetimeMs);
 previous=first;const second=await createMemberSession('id');assert.notEqual(second,first);assert.equal(linked[3].previousHash,digest(first));
 verified=false;await assert.rejects(createMemberSession('id'));
});
