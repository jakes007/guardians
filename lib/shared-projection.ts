import {randomUUID} from 'node:crypto';
import type {ProjectionOutcome} from './cost-trace';
// RTDB drops nulls/empty arrays; cache exact JSON in a string.
export type Projection={key:string;version:string;until:number;payload?:string;owner?:string};
export type ProjectionStore={
  version:()=>Promise<string>;
  get:(slot:string)=>Promise<{value:Projection|null;etag:string}>;
  put:(slot:string,etag:string,value:Projection)=>Promise<boolean>;
};
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function readSharedProjection<T>(store:ProjectionStore,slot:string,key:string,ttl:number,read:()=>Promise<T>,options:{now?:()=>number;sleep?:(ms:number)=>Promise<void>;maxBytes?:number;onOutcome?:(outcome:ProjectionOutcome)=>void}={}):Promise<T>{
  const now=options.now??Date.now,sleep=options.sleep??delay,maxBytes=options.maxBytes??131072;
  const note=(outcome:ProjectionOutcome)=>{try{options.onOutcome?.(outcome)}catch{}};
  const fallback=(outcome:ProjectionOutcome='fallback')=>{note(outcome);return read()};
  let version:string,entry:{value:Projection|null;etag:string};
  try{version=await store.version();entry=await store.get(slot)}catch{return fallback()}
  const owner=randomUUID();
  // Lock only the same key/version; a fresh mutation supersedes an old lease.
  for(let i=0;i<8;i++){
    const v=entry.value;
    if(v?.key===key&&v.version===version&&v.until>now()){
      if(typeof v.payload==='string'){
        try{const value=JSON.parse(v.payload) as T;const current=await store.version();if(current===version){note('hit');return value}version=current;entry=await store.get(slot);continue}catch{return fallback()}
      }
      if(v.owner){await sleep(125);try{entry=await store.get(slot);version=await store.version();continue}catch{return fallback()}}
    }
    let locked:boolean;
    try{locked=await store.put(slot,entry.etag,{key,version,owner,until:now()+10000})}catch{return fallback()}
    if(!locked){try{entry=await store.get(slot);version=await store.version();continue}catch{return fallback()}}
    // A failed authoritative read is not retried as a cache failure.
    let value:T;
    try{value=await read()}catch(error){try{const lease=await store.get(slot);if(lease.value?.owner===owner)await store.put(slot,lease.etag,{key,version,until:0})}catch{}note('source-error');throw error}
    let invalidated=false,oversized=false;
    try{
      const payload=JSON.stringify(value);
      oversized=typeof payload!=='string'||Buffer.byteLength(payload)>maxBytes;
      const current=await store.version();invalidated=current!==version;
      const lease=await store.get(slot);
      if(lease.value?.owner===owner){
        if(typeof payload==='string'&&Buffer.byteLength(payload)<=maxBytes&&current===version)await store.put(slot,lease.etag,{key,version,until:now()+ttl,payload});
        else await store.put(slot,lease.etag,{key,version,until:0});
      }
      // A mutation during the cold read invalidates this candidate. Reconcile
      // once, rather than publishing stale visibility under the new version.
    }catch{/* Keep the successful authoritative response. */}
    if(invalidated)return fallback('invalidated-retry');
    note(oversized?'oversized':'rebuild');return value;
  }
  return fallback('contention');
}
