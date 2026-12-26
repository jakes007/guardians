import 'server-only';
import {randomUUID} from 'node:crypto';

// A tiny invalidation signal, never a score, credential, player ID or event ID.
// Firestore remains authoritative. Failed signals cannot lose a saved result;
// clients periodically reconcile even if this database is unavailable.
let inflight:Promise<void>|undefined,queued=false,queuedRecords=false;
async function publish(records=false){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return;
  queued=true;queuedRecords||=records;
  if(!inflight)inflight=(async()=>{
    const {privateRealtime,viewerDatabaseUrl}=await import('./viewer-presence');
    if(!viewerDatabaseUrl()){queued=queuedRecords=false;return}
    while(queued){const history=queuedRecords;queued=queuedRecords=false;await privateRealtime('liveChange/v1','PATCH',{version:randomUUID(),...(history?{records:randomUUID()}:{})},'?print=silent')}
  })().catch(()=>{queued=queuedRecords=false}).finally(()=>{inflight=undefined});
  await inflight;
}
export async function notifyLiveChange(records=false){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return;
  // Run after the response: a slow signal should not slow the scorer's keypad.
  try{const {after}=await import('next/server');after(()=>publish(records))}catch{await publish(records)}
}
export async function afterLiveMutation<T>(work:Promise<T>,changed:(result:T)=>boolean,history=true):Promise<T>{
  const result=await work;
  // Administrative mutations invalidate before acknowledging visibility/settings.
  // Ordinary visit batches still publish after their response.
  if(changed(result)){if(history)await publish(true);else await notifyLiveChange()}
  return result;
}

export async function liveChangeVersion(records=false):Promise<string>{
  const {privateRealtime,viewerDatabaseUrl}=await import('./viewer-presence');
  if(!viewerDatabaseUrl())throw Error('Live change signal unavailable');
  const value=await privateRealtime('liveChange/v1');
  if(value===null)return 'initial';
  const version=records?(value.records??'initial'):value.version;
  if(version!=='initial'&&(typeof version!=='string'||!/^[a-f0-9-]{36}$/.test(version)))throw Error('Invalid live change signal');
  return version;
}
