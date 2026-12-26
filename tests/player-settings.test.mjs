import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const hash='a'.repeat(64),other='b'.repeat(64),now=Date.now(),grant=id=>({hash:id,createdAt:now-1000,lastActiveAt:now-500,touchedAt:now-500,expiresAt:now+700000});
const digest=v=>createHash('sha256').update(v).digest('hex');
let sessions=[grant(hash),grant(other)],playerId='p',origin=true,authorized=true,admin=false,credentialUid='uid',provider='password',rate=true,cleared=0;
let deleted=[],writes=[],calls=[],deviceRows={};
const player={uid:'uid',email:'member@example.test',name:'Test Player',cellphone:'0123456789',playerId:'p',sessionHash:hash,activeSessions:[{current:true,createdAt:now-1000,lastActiveAt:now-500},{current:false,createdAt:now-1000,lastActiveAt:now-500}]};
const db={doc:path=>({path}),runTransaction:async fn=>fn({
  get:async ref=>({get:k=>k==='playerId'?playerId:k==='sessions'?sessions:undefined,exists:true}),
  getAll:async(...args)=>{const fields=args.pop();assert.deepEqual(fields,{fieldMask:['uid','role','playerId']});return args.map(ref=>({ref,exists:!!deviceRows[ref.path],get:key=>deviceRows[ref.path]?.[key]}))},
  update:(ref,v)=>{writes.push([ref.path,v]);sessions=v.sessions},
  delete:ref=>deleted.push(ref.path)
})};
globalThis.settingsMock={
  currentPlayer:async()=>authorized?player:null,currentAdmin:async()=>null,services:()=>({db,auth:{getUser:async()=>({email:player.email,emailVerified:true,providerData:[{providerId:provider}]})}}),
  isAdmin:async()=>admin,sameOrigin:async()=>origin,allowAttempt:async()=>rate,digest,encrypt:v=>v,
  firebaseRequest:async(method,data)=>{calls.push([method,data]);return {idToken:'test-token',localId:credentialUid}},
  clearMemberCookies:async()=>{cleared++},setupMailReady:()=>true
};
registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith('/app/player/settings-actions.ts')||ctx.parentURL?.endsWith('/app/api/push-subscription/route.ts')){
    if(name.endsWith('/member-session-policy'))return {shortCircuit:true,url:new URL('../lib/member-session-policy.ts',import.meta.url).href};
    if(name.endsWith('/push-enrollment'))return {shortCircuit:true,url:new URL('../lib/push-enrollment.ts',import.meta.url).href};
    return {shortCircuit:true,url:'data:text/javascript,export const {currentPlayer,currentAdmin,services,isAdmin,sameOrigin,allowAttempt,digest,encrypt,firebaseRequest,clearMemberCookies,setupMailReady}=globalThis.settingsMock'};
  }
  return next(name,ctx);
}});
const {readPlayerSettings,signOutOtherDevices,changePlayerPassword}=await import('../app/player/settings-actions.ts');
const {POST}=await import('../app/api/push-subscription/route.ts');

test('Settings returns only the current player details, safe session summaries and password capability',async()=>{
  const result=await readPlayerSettings();assert.equal(result.name,player.name);assert.equal(result.password,'change');assert.equal(result.sessions.length,2);
  assert.ok(!JSON.stringify(result).includes(hash));assert.ok(!JSON.stringify(result).includes('uid'));
  provider='google.com';assert.equal((await readPlayerSettings()).password,'create');provider='password';
  authorized=false;await assert.rejects(readPlayerSettings());authorized=true;
});
test('Sign out others retains the currently verified grant and avoids repeat writes',async()=>{
  sessions=[grant(hash),grant(other)];writes=[];origin=false;assert.equal(await signOutOtherDevices(),false);assert.equal(writes.length,0);origin=true;
  assert.equal(await signOutOtherDevices(),true);assert.deepEqual(sessions.map(s=>s.hash),[hash]);assert.equal(writes.length,1);
  assert.equal(await signOutOtherDevices(),true);assert.equal(writes.length,1);
  sessions=[grant(other)];assert.equal(await signOutOtherDevices(),false);assert.equal(writes.length,1);
  sessions=[grant(hash),grant(other)];playerId='different';assert.equal(await signOutOtherDevices(),false);playerId='p';
});
test('Password change verifies current credentials and UID, then removes sessions only after confirmed update',async()=>{
  const form=new FormData();form.set('current','oldpass');form.set('password','newpass');form.set('confirmation','mismatch');
  writes=[];calls=[];cleared=0;assert.equal(await changePlayerPassword(form),'invalid');assert.equal(calls.length,0);
  form.set('confirmation','newpass');credentialUid='other';assert.equal(await changePlayerPassword(form),'wrong');assert.equal(calls.length,1);assert.equal(writes.length,0);
  credentialUid='uid';calls=[];admin=true;assert.equal(await changePlayerPassword(form),'invalid');assert.equal(calls.length,0);admin=false;
  sessions=[grant(hash),grant(other)];assert.equal(await changePlayerPassword(form),'changed');
  assert.deepEqual(calls.map(v=>v[0]),['signInWithPassword','update']);assert.equal(calls[0][1].email,player.email);
  assert.deepEqual(sessions,[]);assert.equal(cleared,1);
});
test('Device opt-out can delete only endpoints of the authenticated current player account',async()=>{
  const own='c'.repeat(64),foreign='d'.repeat(64),stale='e'.repeat(64);
  deviceRows={['pushSubscriptions/'+own]:{uid:'uid',role:'player',playerId:'p'},['pushSubscriptions/'+foreign]:{uid:'other',role:'player',playerId:'p'},['pushSubscriptions/'+stale]:{uid:'uid',role:'player',playerId:'wrong'}};
  const req=(hashes,owner=digest('push:player:uid'))=>new Request('https://example.test/api/push-subscription',{method:'POST',body:JSON.stringify({role:'player',owner,action:'unsubscribe',endpointHashes:hashes})});
  deleted=[];assert.equal((await POST(req([own,foreign]))).status,204);assert.deepEqual(deleted,['pushSubscriptions/'+own]);
  assert.equal((await POST(req([foreign,stale]))).status,204);assert.equal(deleted.length,1);
  assert.equal((await POST(req([own],'other'))).status,401);assert.equal((await POST(req(['invalid']))).status,400);
  rate=false;assert.equal((await POST(req([own]))).status,429);rate=true;assert.equal(deleted.length,1);
});
test('Explicit device opt-out survives entry and suppresses automatic enrollment; enabling is explicit',async()=>{
  const bag=new Map(),requestBodies=[],endpoint='https://fcm.googleapis.com/fcm/send/test';
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>bag.get(k)??null,setItem:(k,v)=>bag.set(k,v),removeItem:k=>bag.delete(k)}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>({endpoint,toJSON:()=>({endpoint})})}})}}});
  Object.defineProperty(globalThis,'window',{configurable:true,value:{isSecureContext:true,Notification:{},PushManager:{},dispatchEvent:()=>{}}});
  Object.defineProperty(globalThis,'Notification',{configurable:true,value:{permission:'granted'}});
  globalThis.fetch=async(url,options)=>{requestBodies.push(JSON.parse(options.body));return new Response(null,{status:204})};
  const mod=await import('../app/device-push.ts'),owner=digest('owner');
  await mod.enroll(owner,'player');assert.equal(await mod.devicePushState(owner),'enabled');assert.equal(requestBodies.length,1);
  assert.equal(await mod.disableDevicePush(owner,'player'),'off');assert.equal(mod.pushOptedOut(owner),true);
  assert.equal(requestBodies[1].action,'unsubscribe');assert.deepEqual(requestBodies[1].endpointHashes,[digest(endpoint)]);
  await mod.enroll(owner,'player');assert.equal(requestBodies.length,2);
  assert.equal(await mod.devicePushState(owner),'off');assert.equal(mod.pushOptedOut('other'),false);
  assert.equal(await mod.enableDevicePush(owner,'player'),'enabled');assert.equal(mod.pushOptedOut(owner),false);assert.equal(requestBodies[2].action,'subscribe');
  globalThis.fetch=async()=>new Response(null,{status:503});await assert.rejects(mod.disableDevicePush(owner,'player'));assert.equal(mod.pushOptedOut(owner),false);
});
test('Immersive preferences remain on the device and depend on a real gesture',()=>{
  const display=readFileSync('app/device-display.ts','utf8');
  assert.ok(display.includes('localStorage.setItem(key,mode)'));assert.ok(display.includes('document.documentElement.requestFullscreen()'));
  assert.ok(display.includes('document.exitFullscreen()'));assert.match(display,/event.isTrusted/);assert.match(display,/display-mode: standalone/);
  assert.ok(readFileSync('app/notification-prompt.tsx','utf8').includes('if(pushOptedOut(owner))'));
});

test('Display switch persists only confirmed modes and reports OS-controlled fullscreen honestly',async()=>{
  const store=new Map();
  let fullscreen=null,controlled=false,allowed=true,reject=false;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}});
  Object.defineProperty(globalThis,'window',{configurable:true,value:{matchMedia:()=>({matches:controlled}),dispatchEvent:()=>{}}});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    get fullscreenElement(){return fullscreen},get fullscreenEnabled(){return allowed},
    documentElement:{requestFullscreen:async()=>{if(reject)throw Error('not granted');fullscreen={}}},
    exitFullscreen:async()=>{fullscreen=null}
  }});
  const {displayState,displayPreference,selectDisplay}=await import('../app/device-display.ts');
  assert.equal(displayPreference(),'normal');
  assert.equal(await selectDisplay('immersive'),'immersive');assert.equal(displayState().immersive,true);assert.equal(displayPreference(),'immersive');
  assert.equal(await selectDisplay('normal'),'normal');assert.equal(displayState().immersive,false);assert.equal(displayPreference(),'normal');
  reject=true;await assert.rejects(selectDisplay('immersive'));assert.equal(displayPreference(),'normal');reject=false;
  allowed=false;assert.equal(await selectDisplay('immersive'),'unsupported');assert.equal(displayPreference(),'normal');
  controlled=true;assert.equal(await selectDisplay('normal'),'controlled');assert.equal(displayState().immersive,true);assert.equal(displayPreference(),'normal');
});
