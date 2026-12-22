import {registerHooks} from 'node:module';
import {randomBytes} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as codes from '../lib/password-code.ts';
process.env.GUARDIANS_OAUTH_KEY=randomBytes(32).toString('base64');
const rows=new Map();
let sent,admin=false,password=false,changed=0,session;
const db={
  doc:path=>({path,get:async()=>({exists:rows.has(path),get:k=>rows.get(path)?.[k]})}),
  runTransaction:fn=>fn({get:r=>r.get(),set:(r,v)=>rows.set(r.path,v),update:(r,v)=>Object.assign(rows.get(r.path),v),delete:r=>rows.delete(r.path)})
};
const email='player@example.test';
rows.set('playerEmailIndex/'+email,{playerId:'p'});
rows.set('players/p',{authUid:'u',emailNormalized:email});
const auth={
  getUserByEmail:async()=>({uid:'u',email,emailVerified:true,providerData:[{providerId:'google.com'},...(password?[{providerId:'password'}]:[])]}),
  updateUser:async uid=>{assert.equal(uid,'u');changed++}
};
globalThis.setupMock={...codes,cookies:async()=>({get:()=>({value:session}),set:(_,v)=>session=v,delete:()=>session=undefined}),
  headers:async()=>({get:()=>null}),sameOrigin:async()=>true,allowAttempt:async()=>true,
  digest:s=>s,services:()=>({db,auth}),isAdmin:async()=>admin,setupMailReady:()=>true,
  sendSetupEmail:async(to,code)=>{assert.equal(to,email);sent=code},login:async()=> 'player'
};
registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith('/app/auth/code-actions.ts')){
    return {shortCircuit:true,url:'data:text/javascript,export const {cookies,headers,sameOrigin,allowAttempt,digest,secureCookie,services,isAdmin,setupMailReady,sendSetupEmail,login,issueCode,verifySetup,consumeSetup,setupNonce,setupLifetime}=globalThis.setupMock'};
  }
  return next(name,ctx);
}});
const {requestCode,checkCode,addPassword}=await import('../app/auth/code-actions.ts');
test('Only a verified Google player without a password may add one once',async()=>{
  assert.ok(await requestCode('unknown@example.test'));
  admin=true;await requestCode(email);admin=false;
  password=true;await requestCode(email);password=false;
  assert.equal(sent,undefined);
  const data=new FormData();
  data.set('email',email);data.set('password','example123');data.set('confirmPassword','example123');
  assert.ok(await requestCode(email));
  assert.match(sent,/^\d{6}$/);
  assert.equal(await addPassword(data),'expired');
  assert.ok(await checkCode(email,sent));
  rows.get('players/p').resetUid='u';
  assert.equal(await addPassword(data),'expired');
  delete rows.get('players/p').resetUid;
  assert.equal(await addPassword(data),'player');
  assert.equal(await addPassword(data),'expired');
  assert.equal(changed,1);
});
