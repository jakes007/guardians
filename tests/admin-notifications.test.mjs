import test from 'node:test';
import assert from 'node:assert/strict';
import {validNotice,noticeDeviceAlert} from '../lib/notice-policy.ts';
import {notificationRequested,notificationDestination,consumeNotificationIntent} from '../lib/notification-navigation.ts';
import {createECDH,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {generateRequestDetails,generateVAPIDKeys} from 'web-push';

const first={id:'a'.repeat(36),link:'b'.repeat(64)},second={id:'c'.repeat(36),link:'d'.repeat(64)};
const draft={title:'Practice',message:'Friday',key:'f'.repeat(36),push:false,to:[first]};
test('Private ledger updates cannot target a different player or a group',()=>{
  const notice={...draft,source:{kind:'player',player:first.id,id:'payment'}};
  assert.ok(validNotice(notice));
  assert.equal(validNotice({...notice,to:[second]}),false);
  assert.equal(validNotice({...notice,to:[first,second]}),false);
});
test('Club announcements require explicit, unique recipients and bounded content',()=>{
  assert.ok(validNotice({...draft,to:[first,second]}));
  for(const change of [{to:[]},{to:[first,first]},{title:' '},{message:'x'.repeat(1001)},{push:'yes'},{source:{kind:'fixture',id:'../invalid'}}]){
    assert.equal(validNotice({...draft,...change}),false);
  }
});
test('Device preview is encrypted, with no financial details in the payload',()=>{
  const endpoint='https://fcm.googleapis.com/fcm/send/test',pair=createECDH('prime256v1');pair.generateKeys();
  const keys={p256dh:pair.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')};
  const preview=noticeDeviceAlert(draft,7);
  assert.equal(preview.unread,7);assert.equal(preview.branded,true);
  assert.equal(noticeDeviceAlert(draft,2).unread,2);
  assert.equal(noticeDeviceAlert(draft,-1).unread,undefined);
  assert.equal(preview.title,'Practice');assert.equal(preview.body,'Friday');
  const request=generateRequestDetails({endpoint,keys},JSON.stringify(preview),{vapidDetails:{subject:'mailto:club@example.org',...generateVAPIDKeys()},TTL:3600});
  assert.ok(request.body);assert.ok(request.headers.Authorization);assert.ok(!request.body.includes(Buffer.from('Friday')));
  for(const kind of ['player','club']){
    const financial=noticeDeviceAlert({...draft,title:'Your financial statement',message:'R 50',source:{kind,id:'payment',player:first.id}});
    assert.equal(financial.title,'Guardians');assert.equal(financial.body,'You have a new club update.');assert.equal(financial.branded,false);
  }
  const long=noticeDeviceAlert({...draft,message:'\u{1f600}'.repeat(500)+'\u0000'.repeat(500)},Number.MAX_SAFE_INTEGER);
  assert.ok(Buffer.byteLength(JSON.stringify(long))<=3000);
});
test('Inbox intent is explicit, one-time and does not affect ordinary sign-in',()=>{
  for(const value of [undefined,null,false,1,['1'],'true','/admin'])assert.equal(notificationRequested(value),false);
  assert.equal(notificationRequested('1'),true);
  assert.equal(notificationDestination('/player',false),'/player');
  assert.equal(notificationDestination('/auth?error=session-ended',true),'/auth?error=session-ended&notification=1');
  assert.equal(notificationDestination('/player',true),'/player?notification=1');
  const old=globalThis.window;let location=new URL('https://guardians.example/player?notification=1&other=keep');
  globalThis.window={get location(){return location},history:{state:{safe:true},replaceState(state,unused,url){assert.deepEqual(state,{safe:true});location=new URL(url,location)}}};
  try{assert.equal(consumeNotificationIntent(),true);assert.equal(location.search,'?other=keep');assert.equal(consumeNotificationIntent(),false);location=new URL('/auth?notification=1',location);assert.equal(consumeNotificationIntent(),false)}finally{globalThis.window=old}
});
test('Worker displays preview, handles legacy alerts and routes only a notification click',async()=>{
  const handlers={},alerts=[],opens=[],messages=[],navigations=[],focus=[],badges=[];
  const client=(path)=>({url:'https://guardians.example'+path,postMessage:msg=>messages.push(msg.type),navigate:async destination=>{navigations.push([path,destination]);return {focus:async()=>focus.push(path)}}});
  let windows=[client('/admin'),client('/player')];
  const self={navigator:{setAppBadge:async count=>badges.push(count),clearAppBadge:async()=>badges.push(0)},location:{origin:'https://guardians.example'},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,options)=>alerts.push({title,...options})},clients:{matchAll:async()=>windows,openWindow:async path=>opens.push(path)}};
  vm.runInNewContext(readFileSync(new URL('../public/notifications-sw.js',import.meta.url),'utf8'),{self,URL});
  async function event(type,data){let work;let closed=false;handlers[type]({...data,waitUntil:p=>work=p,notification:{close:()=>closed=true}});await work;return closed}
  await event('push',{data:{json:()=>noticeDeviceAlert(draft,4)}});
  assert.equal(alerts[0].title,'Practice');assert.equal(alerts[0].body,'Friday');assert.equal(alerts[0].tag,'guardians-'+draft.key);assert.deepEqual(messages,['guardians-notification','guardians-notification']);assert.equal(navigations.length,0);
  assert.equal(alerts[0].image,'/icons/guardians-notification-banner.jpg');assert.equal(alerts[0].badge,'/icons/guardians-notification-badge-gdc.png');assert.equal(alerts[0].actions[0].action,'open-message');assert.deepEqual(badges,[4]);
  for(const asset of ['icon','badge','image'])assert.ok(readFileSync(new URL('../public'+alerts[0][asset],import.meta.url)).length>0);
  await event('push',{});assert.equal(alerts[1].body,'You have a new club update.');
  await event('push',{data:{json:()=>noticeDeviceAlert({...draft,source:{kind:'player',id:'payment',player:first.id}},0)}});assert.equal(alerts[2].image,undefined);assert.equal(badges.at(-1),0);
  self.navigator.setAppBadge=async()=>{throw Error('Not supported')};await event('push',{data:{json:()=>noticeDeviceAlert(draft,3)}});assert.equal(alerts[3].title,'Practice');
  self.registration.showNotification=async(title,options)=>{if(options.image)throw Error('Not supported');alerts.push({title,...options})};
  await event('push',{data:{json:()=>noticeDeviceAlert(draft,3)}});assert.equal(alerts[4].body,'Friday');assert.equal(alerts[4].image,undefined);
  assert.equal(await event('notificationclick',{action:'open-message'}),true);assert.deepEqual(navigations,[['/player','/player?notification=1']]);assert.deepEqual(focus,['/player']);
  windows=[client('/auth')];await event('notificationclick',{});assert.deepEqual(navigations.at(-1),['/auth','/player?notification=1']);
  windows=[client('/board'),client('/admin')];await event('notificationclick',{});assert.deepEqual(opens,['/player?notification=1']);assert.equal(navigations.length,2);
});
