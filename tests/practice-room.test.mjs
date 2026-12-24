import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const hook=registerHooks({resolve(name,ctx,next){
 if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>({db:globalThis.roomTestDb})'};
 if(name==='@/lib/admin-security')return {shortCircuit:true,url:'data:text/javascript,export const sameOrigin=async()=>true;export const allowAttempt=async(key,limit)=>{globalThis.roomLimits.push({key,limit});return true};export const digest=globalThis.roomDigest'};
 if(name.startsWith('@/lib/'))return next(new URL('lib/'+name.slice(6)+'.ts',root).href,ctx);
 if(name==='./scoring')return next('./scoring.ts',ctx);
 return next(name,ctx);
}});
globalThis.roomDigest=value=>createHash('sha256').update(value).digest('hex');
const {POST}=await import('../app/api/practice/route.ts');hook.deregister();
function db(collision=false){
 const rows=new Map(),reads=[],writes=[];let attempts=0;
 const ref=id=>({id,create:async value=>{attempts++;if(collision&&attempts===1)throw Object.assign(Error('Collision'),{code:6});if(rows.has(id))throw Object.assign(Error('Exists'),{code:6});writes.push('create');rows.set(id,structuredClone(value))},get:async()=>{reads.push(id);return {data:()=>structuredClone(rows.get(id))}}});
 globalThis.roomTestDb={collection:name=>{assert.equal(name,'practiceRooms');return {doc:ref,where:()=>({limit:()=>({select:()=>({get:async()=>{reads.push('stale');return {size:0}}})})})}},runTransaction:async fn=>fn({get:r=>r.get(),update:(r,value)=>{writes.push('update');rows.set(r.id,{...rows.get(r.id),...structuredClone(value)})},delete:r=>{writes.push('delete');rows.delete(r.id)}})};
 globalThis.roomLimits=[];
 return {rows,reads,writes,attempts:()=>attempts};
}
async function post(payload){
 const res=await POST(new Request('http://local/api/practice',{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'example-test'},body:JSON.stringify(payload)}));return {status:res.status,data:await res.json()};
}
test('four-digit room starts at the requested rung and joining boards inherit the current room target',async()=>{
 const m=db(true);
 const created=await post({action:'create',target:193,roomTarget:193});assert.equal(created.status,200);assert.match(created.data.code,/^\d{4}$/);assert.equal(created.data.target,193);assert.equal(m.attempts(),2);assert.deepEqual(m.writes,['create']);assert.deepEqual(m.reads,['stale']);assert.equal(m.rows.size,1);
 const {code,token}=created.data;
 const joined=await post({action:'join',code,target:171,roomTarget:171});assert.equal(joined.status,200);assert.equal(joined.data.target,193);assert.equal(joined.data.board,2);assert.notEqual(joined.data.token,token);
 const advanced=await post({action:'finish',code,token,target:193,visits:[{points:100,darts:3},{points:53,darts:3},{points:40,darts:1}]});assert.equal(advanced.data.target,204);
 const late=await post({action:'join',code,target:171});assert.equal(late.data.target,204);assert.equal(late.data.board,3);
 assert.ok(globalThis.roomLimits.every(x=>x.limit===20));
});
test('host can start at 171; malformed rungs and non-four-digit joins never touch Firestore',async()=>{
 const m=db();
 for(const roomTarget of [194,523,'193',null,0])assert.equal((await post({action:'create',roomTarget})).status,400);
 for(const code of ['123','12345','12345678','ab12'])assert.equal((await post({action:'join',code})).status,400);
 assert.deepEqual(m.reads,[]);assert.deepEqual(m.writes,[]);assert.deepEqual(globalThis.roomLimits,[]);
 const restart=await post({action:'create',target:193,roomTarget:171});assert.equal(restart.data.target,171);
 const legacy=await post({action:'create',target:193});assert.equal(legacy.data.target,171);
});
test('authenticated legacy room sessions can still read and leave without permitting new eight-digit joins',async()=>{
 const m=db();const code='12345678',token='a'.repeat(48),id=globalThis.roomDigest(code);
 m.rows.set(id,{target:193,wins:[0,0,0],winner:0,expires:Date.now()+60000,keys:[globalThis.roomDigest(token)]});
 assert.equal((await post({action:'join',code})).status,400);
 assert.equal((await post({action:'read',code,token})).data.target,193);
 assert.equal((await post({action:'leave',code,token})).data.left,true);
 assert.equal(m.rows.size,0);
});
