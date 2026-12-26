import {randomUUID} from 'node:crypto';
// RTDB drops nulls/empty arrays; cache exact JSON in a string.
export type Projection={key:string;version:string;until:number;payload?:string;owner?:string};
export type ProjectionStore={
  version:()=>Promise<string>;
  get:(slot:string)=>Promise<{value:Projection|null;etag:string}>;
  put:(slot:string,etag:string,value:Projection)=>Promise<boolean>;
};
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function readSharedProjection<T>(store:ProjectionStore,slot:string,key:string,ttl:number,read:()=>Promise<T>,options:{now?:()=>number;sleep?:(ms:number)=>Promise<void>;maxBytes?:number}={}):Promise<T>{
  const now=options.now??Date.now,sleep=options.sleep??delay,maxBytes=options.maxBytes??131072;
  let version:string,entry:{value:Projection|null;etag:string};
  try{version=await store.version();entry=await store.get(slot)}catch{return read()}
  const owner=randomUUID();
  // Lock only the same key/version; a fresh mutation supersedes an old lease.
  for(let i=0;i<8;i++){
    const v=entry.value;
    if(v?.key===key&&v.version===version&&v.until>now()){
      if(typeof v.payload==='string'){
        try{const value=JSON.parse(v.payload) as T;const current=await store.version();if(current===version)return value;version=current;entry=await store.get(slot);continue}catch{return read()}
      }
      if(v.owner){await sleep(125);try{entry=await store.get(slot);version=await store.version();continue}catch{return read()}}
    }
    let locked:boolean;
    try{locked=await store.put(slot,entry.etag,{key,version,owner,until:now()+10000})}catch{return read()}
    if(!locked){try{entry=await store.get(slot);version=await store.version();continue}catch{return read()}}
    // A failed authoritative read is not retried as a cache failure.
    let value:T;
    try{value=await read()}catch(error){try{const lease=await store.get(slot);if(lease.value?.owner===owner)await store.put(slot,lease.etag,{key,version,until:0})}catch{}throw error}
    let invalidated=false;
    try{
      const payload=JSON.stringify(value);
      const current=await store.version();invalidated=current!==version;
      const lease=await store.get(slot);
      if(lease.value?.owner===owner){
        if(typeof payload==='string'&&Buffer.byteLength(payload)<=maxBytes&&current===version)await store.put(slot,lease.etag,{key,version,until:now()+ttl,payload});
        else await store.put(slot,lease.etag,{key,version,until:0});
      }
      // A mutation during the cold read invalidates this candidate. Reconcile
      // once, rather than publishing stale visibility under the new version.
    }catch{/* Keep the successful authoritative response. */}
    if(invalidated)return read();
    return value;
  }
  return read();
}
