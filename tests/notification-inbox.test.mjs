import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const records=new Map(),ops={reads:0,writes:0,queries:[]};
const snapshot=path=>({exists:records.has(path),get:key=>records.get(path)?.[key]});
function ref(path){
  return {path,get:async()=>{ops.reads++;return snapshot(path)},collection:name=>({
    doc:id=>ref(path+'/'+name+'/'+id),
    orderBy:(field,order)=>{
      let before=Infinity,limit;
      const query={startAfter(value){before=value;return query},limit(value){limit=value;return query},async get(){
        ops.queries.push({field,order,before,limit});
        const prefix=path+'/'+name+'/';
        return {docs:[...records.keys()].filter(k=>k.startsWith(prefix)&&records.get(k).seq<before).sort((a,b)=>records.get(b).seq-records.get(a).seq).slice(0,limit).map(snapshot)}
      }};return query
    }
  })};
}
const db={doc:ref,runTransaction:async fn=>fn({
  get:async r=>{ops.reads++;return snapshot(r.path)},
  set:(r,data)=>{ops.writes++;records.set(r.path,data)},
  create:(r,data)=>{assert(!records.has(r.path));ops.writes++;records.set(r.path,data)},
  update:(r,data)=>{assert(records.has(r.path));ops.writes++;records.set(r.path,{...records.get(r.path),...data})}
})};
globalThis.inboxTestDb=db;
const hooks=registerHooks({resolve(spec,ctx,next){
  if(spec==='server-only')return next('data:text/javascript,export{}',ctx);
  if(spec==='./guardians'&&ctx.parentURL?.includes('notification-inbox'))return next('data:text/javascript,export const services=()=>({db:globalThis.inboxTestDb})',ctx);
  return next(spec,ctx)
}});
const {appendNotification,listNotifications,readNotification,unreadNotifications}=await import('../lib/notification-inbox.ts');
hooks.deregister();

test('inbox is private per account and newest-first bounded pages; mark one is idempotent and mark all is a single write',async()=>{
  const a='a'.repeat(64),b='b'.repeat(64);
  for(let i=1;i<=30;i++)assert.equal(await appendNotification(a,'Notice '+i,'Club update'),i);
  await appendNotification(b,'Other account','Separate inbox');
  assert.equal(await unreadNotifications(a),30);
  assert.equal(await unreadNotifications(b),1);
  const first=await listNotifications(a);
  assert.equal(first.items.length,25);assert.equal(first.items[0].seq,30);assert.equal(first.items.at(-1).seq,6);assert.equal(first.next,6);
  const second=await listNotifications(a,first.next);assert.deepEqual(second.items.map(x=>x.seq),[5,4,3,2,1]);assert.equal(second.next,null);
  assert.equal(ops.queries[0].limit,26);assert.equal(ops.queries[1].limit,26);
  assert.equal(await readNotification(a,30),29);const writes=ops.writes;
  assert.equal(await readNotification(a,30),29);assert.equal(ops.writes,writes);
  assert.equal(await readNotification(a,'all'),0);assert.equal(ops.writes,writes+1);
  assert.ok((await listNotifications(a)).items.every(x=>x.read));
  assert.equal(await appendNotification(a,'Newest','After mark all'),31);
  const page=await listNotifications(a);assert.equal(page.unread,1);assert.equal(page.items[0].read,false);assert.ok(page.items.slice(1).every(x=>x.read));
  assert.equal(await unreadNotifications(b),1);
});
