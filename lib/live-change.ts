import 'server-only';
import {randomUUID} from 'node:crypto';

// A tiny invalidation signal, never a score, credential, player ID or event ID.
// Firestore remains authoritative. Failed signals cannot lose a saved result;
// clients periodically reconcile even if this database is unavailable.
let inflight:Promise<void>|undefined,queued=false;
async function publish(){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return;
  queued=true;
  if(!inflight)inflight=(async()=>{
    const {privateRealtime,viewerDatabaseUrl}=await import('./viewer-presence');
    if(!viewerDatabaseUrl()){queued=false;return}
    while(queued){queued=false;await privateRealtime('liveChange/v1','PUT',{version:randomUUID()},'?print=silent')}
  })().catch(()=>{queued=false}).finally(()=>{inflight=undefined});
  await inflight;
}
export async function notifyLiveChange(){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return;
  // Run after the response: a slow signal should not slow the scorer's keypad.
  try{const {after}=await import('next/server');after(publish)}catch{await publish()}
}
export async function afterLiveMutation<T>(work:Promise<T>,changed:(result:T)=>boolean):Promise<T>{
  const result=await work;
  if(changed(result))await notifyLiveChange();
  return result;
}

export async function liveChangeVersion():Promise<string>{
  const {privateRealtime,viewerDatabaseUrl}=await import('./viewer-presence');
  if(!viewerDatabaseUrl())throw Error('Live change signal unavailable');
  const value=await privateRealtime('liveChange/v1');
  if(value===null)return 'initial';
  if(typeof value?.version!=='string'||!/^[a-f0-9-]{36}$/.test(value.version))throw Error('Invalid live change signal');
  return value.version;
}
