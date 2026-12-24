import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMemberCookie,activeMemberGrants,registerMemberGrant,findMemberGrant,touchMemberGrant,memberIdleDeadline,memberIdleMs,memberTouchMs,memberSessionLifetimeMs} from '../lib/member-session-policy.ts';
const now=Date.now(),grant=(letter,createdAt=now)=>({hash:letter.repeat(64),createdAt,expiresAt:createdAt+memberSessionLifetimeMs,lastActiveAt:createdAt,touchedAt:createdAt});
const a=grant('a'),b=grant('b',now+1000),c=grant('c',now+2000);
test('Two devices allowed; third removes only the oldest; signing in again on same device replaces it',()=>{
 const two=registerMemberGrant([a],b,undefined,now+1000);assert.deepEqual(two,[a,b]);
 assert.deepEqual(registerMemberGrant(two,c,undefined,now+2000),[b,c]);
 assert.deepEqual(registerMemberGrant(two,c,b.hash,now+2000),[a,c]);
 assert.equal(findMemberGrant([b,c],a.hash,now+2000),undefined);
});
test('An idle or expired device cannot be renewed',()=>{
 assert.equal(touchMemberGrant([a],a.hash,now+memberIdleMs,0),null);
 const renewed={...a,lastActiveAt:now+memberSessionLifetimeMs-1000,touchedAt:now+memberSessionLifetimeMs-1000};
 assert.equal(memberIdleDeadline(renewed),a.expiresAt);
 assert.deepEqual(activeMemberGrants([renewed],a.expiresAt),[]);
 assert.deepEqual(registerMemberGrant([a],grant('d',now+memberIdleMs),undefined,now+memberIdleMs),[grant('d',now+memberIdleMs)]);
});
test('Only genuine activity advances idle clock; touch writes are restricted to once every two minutes',()=>{
 assert.equal(touchMemberGrant([a],a.hash,now+3000,0).changed,false);
 const touch=touchMemberGrant([a,b],a.hash,now+memberTouchMs+1000,1000);
 assert.equal(touch.changed,true);assert.equal(touch.grant.lastActiveAt,now+memberTouchMs);assert.equal(touch.grant.expiresAt,a.expiresAt);
 assert.deepEqual(touch.sessions[1],b);assert.equal(touchMemberGrant(touch.sessions,a.hash,now+memberTouchMs+2000,0).changed,false);
 for(const v of [-1,NaN,Infinity,memberTouchMs+5001])assert.equal(touchMemberGrant([a],a.hash,now+memberTouchMs+1000,v),null);
});
test('Only an exact composed cookie with independent random grant is accepted',()=>{
 assert.equal(parseMemberCookie('legacy'),null);assert.equal(parseMemberCookie('token~'+ 'x'.repeat(43)+'~'),null);
 assert.deepEqual(parseMemberCookie('token~'+'x'.repeat(43)),{token:'token',grant:'x'.repeat(43)});
});
