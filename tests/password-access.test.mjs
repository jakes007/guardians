import {registerHooks} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
let allowed = true;
globalThis.mockAccess = {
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
    return {localId:'p',idToken:'test'};
  },
};
registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith('/app/admin/actions.ts')){
    const exports = 'headers,cookies,redirect,cookieName,memberCookieName,services,isAdmin,requireAdmin,allowAttempt,createAdminSession,createMemberSession,digest,firebaseRequest,sameOrigin,secureCookie,deletePlayer,listPlayers,linkVerifiedPlayer,savePlayer,unlinkPlayer,validatePlayer';
    return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent('export const {'+exports+'} = globalThis.mockAccess;')};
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
  assert.equal((await createMemberAccount(form)).ok,true);
  assert.deepEqual(calls,[]);
  form.set('email','player@example.test');
  assert.equal((await createMemberAccount(form)).ok,true);
  assert.deepEqual(calls,['signUp','VERIFY_EMAIL']);
});
