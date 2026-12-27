import 'server-only';
import {randomUUID} from 'node:crypto';
import {liveSignalPatch,liveVersions} from './live-change-policy';

// Tiny invalidation signals, never a score, credential, player ID or event ID.
// Firestore remains authoritative; regular periodic reconciliation remains.
let inflight:Promise<void>|undefined,queued=false,queuedRecords=false,queuedPresence=false;
async function publish(records=false,presence=false){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return;
  queued=true;queuedRecords||=records;queuedPresence||=presence;
  if(!inflight)inflight=(async()=>{
    const {privateRealtime,viewerDatabaseUrl}=await import('./viewer-presence');
    if(!viewerDatabaseUrl()){queued=queuedRecords=queuedPresence=false;return}
    while(queued){
      const history=queuedRecords,control=queuedPresence;queued=queuedRecords=queuedPresence=false;
      await privateRealtime('liveChange/v1','PATCH',liveSignalPatch(history,control,randomUUID),'?print=silent');
    }
  })().catch(()=>{queued=queuedRecords=queuedPresence=false}).finally(()=>{inflight=undefined});
  await inflight;
}
export async function notifyLiveChange(records=false,presence=false){
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return;
  // Run after the response: a slow signal should not slow the scorer's keypad.
  try{const {after}=await import('next/server');after(()=>publish(records,presence))}catch{await publish(records,presence)}
}
export async function afterLiveMutation<T>(work:Promise<T>,changed:(result:T)=>boolean,history=true):Promise<T>{
  const result=await work;
  // Administrative mutations invalidate before acknowledging visibility/settings.
  // Ordinary score batches and open-match claims still publish after response.
  if(changed(result)){if(history)await publish(true,true);else await notifyLiveChange()}
  return result;
}
export async function liveChangeVersions(){
  const {privateRealtime,viewerDatabaseUrl}=await import('./viewer-presence');
  if(!viewerDatabaseUrl())throw Error('Live change signal unavailable');
  return liveVersions(await privateRealtime('liveChange/v1'));
}
export async function liveChangeVersion(records=false,presence=false):Promise<string>{
  const value=await liveChangeVersions();
  return records?value.recordsVersion:presence?value.presenceVersion:value.version;
}
