import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';

const digest=x=>createHash('sha256').update(x).digest('hex');
const rows=new Map(),sent=[],ops={reads:0,writes:0};
const ref=path=>({path,id:path.split('/').at(-1),collection:name=>({doc:id=>ref(path+'/'+name+'/'+id)}),
  get:async()=>{ops.reads++;return snapshot(path)},update:async data=>{ops.writes++;rows.set(path,{...rows.get(path),...data})}});
const snapshot=path=>({id:ref(path).id,ref:ref(path),exists:rows.has(path),get:key=>rows.get(path)?.[key]});
const db={doc:ref,collection:name=>({doc:id=>ref(name+'/'+id),where:(field,op,values)=>({get:async()=>{
  const docs=[...rows.keys()].filter(k=>k.startsWith(name+'/')&&values.includes(rows.get(k)[field])).map(snapshot);
  ops.reads+=docs.length;return {docs};
}})}),runTransaction:async fn=>fn({
  get:async r=>r.get(),getAll:async(...args)=>{const refs=args.filter(r=>r.path);ops.reads+=refs.length;return refs.map(r=>snapshot(r.path))},
  set:(r,data)=>{ops.writes++;rows.set(r.path,{...rows.get(r.path),...data})},
  create:(r,data)=>{ops.writes++;assert(!rows.has(r.path));rows.set(r.path,data)}
})};
globalThis.brandDelivery={db,digest,send:(device,payload)=>{sent.push({endpoint:device.endpoint,...JSON.parse(payload)})}};
const stubs={
  'server-only':'export {}',
  'web-push':'export const sendNotification=(...args)=>globalThis.brandDelivery.send(...args)',
  '@/lib/guardians':'export const services=()=>({db:globalThis.brandDelivery.db})',
  '@/lib/admin-security':'export const digest=globalThis.brandDelivery.digest; export const decrypt=x=>x',
  '@/lib/push-enrollment':'export const parsePushSubscription=x=>x'
};
const hooks=registerHooks({resolve(spec,ctx,next){
  if(spec in stubs)return next('data:text/javascript,'+encodeURIComponent(stubs[spec]),ctx);
  if(spec==='@/lib/notice-policy')return next(new URL('../lib/notice-policy.ts',import.meta.url).href,ctx);
  return next(spec,ctx);
}});
const {deliver,recipient}=await import('../app/admin/notifications/delivery.ts');
hooks.deregister();

test('Each device receives its own existing transaction unread count with no extra database operations',async()=>{
  const a='a'.repeat(36),b='b'.repeat(36);
  for(const [i,id,unread] of [[1,a,3],[2,b,8]]){
    const uid='uid'+i;
    rows.set('players/'+id,{authUid:uid,firstName:'Player',surname:String(i),linkedAt:1});
    rows.set('notificationInboxes/'+digest('push:player:'+uid),{unread,lastSeq:9});
    const endpoint='https://fcm.googleapis.com/fcm/send/device'+i;
    rows.set('pushSubscriptions/'+digest(endpoint),{playerId:id,uid,role:'player',subscription:JSON.stringify({endpoint})});
  }
  const other='https://fcm.googleapis.com/fcm/send/other';
  rows.set('pushSubscriptions/'+digest(other),{playerId:a,uid:'stale-uid',role:'player',subscription:JSON.stringify({endpoint:other})});
  rows.set('notificationConfig/webPush',{publicKey:'public',privateKey:'private'});
  const notice={key:'f'.repeat(36),title:'Practice',message:'Friday',push:true,to:[a,b].map(id=>recipient(snapshot('players/'+id)))};
  assert.equal(await deliver('admin',notice),2);
  assert.deepEqual(sent.map(x=>[x.endpoint.at(-1),x.unread,x.branded]).sort(),[['1',4,true],['2',9,true]]);
  assert.deepEqual(ops,{reads:9,writes:6});
  assert.equal(await deliver('admin',notice),'already');
  assert.equal(sent.length,2);
});
