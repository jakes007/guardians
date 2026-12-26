import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
let allowed = true;
globalThis.mockAccess = {
  currentPlayer:async()=>null,
  headers: async () => ({get: () => 'local'}),
  sameOrigin: async () => true,
  allowAttempt: async () => allowed,
  digest: email => email,
  services: () => ({
    db: {doc: path => ({get: async () => ({
      exists: path.endsWith('player@example.test') || path === 'players/p',
      get: key => ({playerId:'p',emailNormalized:'player@example.test'})[key],
    })})},
    auth: {getUserByEmail: async email => ({uid:email})},
  }),
  isAdmin: async id => id === 'admin@example.test',
  firebaseRequest: async (method, body) => {
    calls.push(body.requestType || method);
    return {localId:'p',idToken:'test',email:'player@example.test'};
  },
};
registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith('/app/admin/actions.ts')){
    const exports = 'currentPlayer,headers,cookies,redirect,cookieName,memberCookieName,memberActivityMarker,parseMemberCookie,endMemberSession,isAdmin,requireAdmin,allowAttempt,createAdminSession,createMemberSession,digest,sameOrigin,secureCookie,deletePlayer,listPlayers,listPlayersPage,linkVerifiedPlayer,savePlayer,unlinkPlayer,validatePlayer';
    return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent('export const {'+exports+'} = globalThis.mockAccess;export const services=()=>globalThis.mockAccess.services(),firebaseRequest=(...args)=>globalThis.mockAccess.firebaseRequest(...args);')};
  }
  return next(name,ctx);
}});
const {requestPasswordReset,createMemberAccount}=await import('../app/admin/actions.ts');

test('Recovery allows admins and players, keeps unknown emails private and respects throttling',async()=>{
  assert.equal(await requestPasswordReset('invalid'),false);
  assert.equal(await requestPasswordReset('unknown@example.test'),true);
  assert.deepEqual(calls,[]);
  assert.equal(await requestPasswordReset(' Player@example.test '),true);
  assert.equal(await requestPasswordReset('admin@example.test'),true);
  allowed=false;
  assert.equal(await requestPasswordReset('player@example.test'),false);
  allowed=true;
  assert.deepEqual(calls,['PASSWORD_RESET','PASSWORD_RESET']);
});
test('First password requires a registered player and sends verification',async()=>{
  calls.length=0;
  const form=new FormData();
  form.set('email','unknown@example.test');
  form.set('password','example-only-for-test');
  assert.equal((await createMemberAccount(form)).ok,false);
  form.set('confirmPassword','example-only-for-test');
  assert.equal((await createMemberAccount(form)).error,'not-sent');
  assert.deepEqual(calls,[]);
  form.set('email','player@example.test');
  for(const field of ['password','confirmPassword'])form.set(field,'short');
  assert.equal((await createMemberAccount(form)).error,'invalid');
  for(const field of ['password','confirmPassword'])form.set(field,'six123');
  assert.equal((await createMemberAccount(form)).sent,true);
  assert.deepEqual(calls,['signUp','VERIFY_EMAIL']);
});

test('Repeat setup resends verification only after proof of the original password',async()=>{
  const form=new FormData();
  form.set('email','player@example.test');
  form.set('password','example-only-for-test');
  form.set('confirmPassword','example-only-for-test');
  const {services,firebaseRequest}=globalThis.mockAccess;
  const auth={verifyIdToken:async()=>({email_verified:false})};
  globalThis.mockAccess.services=()=>({...services(),auth});
  globalThis.mockAccess.firebaseRequest=async(method,body)=>{
    calls.push(body.requestType || method);
    if(method==='signUp') throw Error('firebase_EMAIL_EXISTS');
    if(method==='signInWithPassword' && body.password!=='example-only-for-test') throw Error('invalid');
    return {idToken:'test',email:'player@example.test'};
  };
  try {
    calls.length=0;
    await createMemberAccount(form);
    assert.deepEqual(calls,['signUp','signInWithPassword','VERIFY_EMAIL']);
    calls.length=0;
    form.set('password','wrong-password');
    form.set('confirmPassword','wrong-password');
    assert.equal((await createMemberAccount(form)).error,'not-sent');
    assert.deepEqual(calls,['signUp','signInWithPassword']);
  } finally {Object.assign(globalThis.mockAccess,{services,firebaseRequest})}
});
