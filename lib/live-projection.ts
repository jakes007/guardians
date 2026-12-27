import 'server-only';
import {createHash} from 'node:crypto';
import type {ProjectionStore} from './shared-projection';
import {traceProjection} from './cost-trace';

// No new public access or billing. Both public and admin slots are server-only.
export async function sharedLiveProjection<T>(key:string,ttl:number,read:()=>Promise<T>,records=false,immutable=false):Promise<T>{
  if(!process.env.GUARDIANS_SERVER_CREDENTIAL)return read();
  const {privateRealtimeResponse,viewerDatabaseUrl}=await import('./viewer-presence');
  if(!viewerDatabaseUrl())return read();
  const {liveChangeVersion}=await import('./live-change');
  const {readSharedProjection}=await import('./shared-projection');
  // Bound cache allocation even for arbitrary event IDs.
  const bucket=parseInt(createHash('sha256').update(key).digest('hex').slice(0,2),16)%(immutable?128:32);
  const slot=immutable?'history-'+bucket:key==='watch'||key==='presence'||key==='fixtures-presence'||key==='admin-boards'?key:'bucket-'+bucket;
  const path=(s:string)=>'liveProjection/v1/'+s;
  const store:ProjectionStore={
    version:()=>immutable?Promise.resolve('immutable-v1'):liveChangeVersion(records,key==='presence'||key==='fixtures-presence'),
    async get(s){
      const res=await privateRealtimeResponse(path(s),'GET',undefined,'',{'X-Firebase-ETag':'true'});
      const etag=res.headers.get('etag');if(!res.ok||!etag)throw Error('Projection unavailable');
      return {value:await res.json(),etag};
    },
    async put(s,etag,value){
      const res=await privateRealtimeResponse(path(s),'PUT',value,'',{'If-Match':etag});
      if(res.status===412)return false;
      if(!res.ok)throw Error('Projection unavailable');
      return true;
    }
  };
  return readSharedProjection(store,slot,key,ttl,read,{onOutcome:outcome=>traceProjection(key,outcome)});
}
