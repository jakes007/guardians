import test from 'node:test';
import assert from 'node:assert/strict';
import {readSharedProjection} from '../lib/shared-projection.ts';
function mock(){let version='first',revision=0,value=null,reads=0,time=100;
 const store={version:async()=>version,get:async()=>({value:structuredClone(value),etag:String(revision)}),put:async(_slot,etag,next)=>{if(etag!==String(revision))return false;value=structuredClone(next);revision++;return true}};
 return {store,now:()=>time,advance:n=>time+=n,change:v=>version=v,source:async()=>{reads++;return {version,players:[],detail:null}},reads:()=>reads,value:()=>value};
}
test('separate clients share one rebuild and preserve empty arrays and nulls',async()=>{
 const m=mock(),read=()=>readSharedProjection(m.store,'watch','watch',8000,m.source,{now:m.now,sleep:()=>new Promise(r=>setTimeout(r,1))});
 const values=await Promise.all(Array.from({length:15},read));
 assert.equal(m.reads(),1);assert(values.every(v=>v.version==='first'&&v.detail===null&&Array.isArray(v.players)));
 m.change('hidden');assert.equal((await read()).version,'hidden');assert.equal(m.reads(),2);
 m.advance(8100);await read();assert.equal(m.reads(),3);
});
test('collision, missed signal, unavailable cache and oversized output do not serve unrelated or truncated data',async()=>{
 const m=mock(),read=(key)=>readSharedProjection(m.store,'bucket',key,5000,m.source,{now:m.now});
 await read('public');await read('admin');assert.equal(m.reads(),2);
 m.advance(5100);await read('admin');assert.equal(m.reads(),3);
 const old=m.store.get;m.store.get=async()=>{throw Error('unavailable')};
 assert.deepEqual(await read('public'),{version:'first',players:[],detail:null});m.store.get=old;
 const big=Array(300).fill('test');const large=await readSharedProjection(m.store,'bucket','large',5000,async()=>big,{maxBytes:10,now:m.now});assert.deepEqual(large,big);assert.equal(m.value().payload,undefined);
});
test('concurrent invalidation during a cache read never returns the old cached public payload',async()=>{
 const m=mock();const read=()=>readSharedProjection(m.store,'watch','watch',5000,m.source,{now:m.now});
 await read();const original=m.store.get;let triggered=false;m.store.get=async slot=>{const v=await original(slot);if(!triggered){triggered=true;m.change('hidden')}return v};
 assert.equal((await read()).version,'hidden');
});
test('staggered spectators share rebuilds rather than multiplying Firestore reads',async()=>{
 const m=mock();const gates=Array.from({length:12},(_,i)=>({tick:i%4,last:-Infinity,version:''}));
 let requests=0;
 for(let s=0;s<3600;s++){m.advance(1000);const changed=String(Math.floor(s/15));m.change(changed);
  for(const g of gates)if(s%4===g.tick&&(g.version!==changed||s-g.last>=15)){requests++;g.last=s;g.version=changed;await readSharedProjection(m.store,'watch','watch',8000,m.source,{now:m.now})}}
 assert(m.reads()<requests/5);console.log({spectatorAuthoritativeWithoutShared:requests,withShared:m.reads()});
});
