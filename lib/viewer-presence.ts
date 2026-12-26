import 'server-only';
import {getApp} from 'firebase-admin/app';
import {services} from './guardians';
import {countViewers,viewerBucket,viewerBuckets,type ViewerCounts} from './viewer-presence-policy';

const databaseUrl='https://dartsapp2026-default-rtdb.europe-west1.firebasedatabase.app';
// Server read/write and public denial were verified on the locked instance.
const viewerPresenceReady=true;
const root='viewerPresence/v1/buckets';
export function viewerKey(){return Buffer.from(process.env.GUARDIANS_OAUTH_KEY||'','base64')}
export function viewerDatabaseUrl(){
  if(!viewerPresenceReady&&process.env.GUARDIANS_VIEWER_PRESENCE_ENABLED!=='true')return null;
  try{
    const project=JSON.parse(Buffer.from(process.env.GUARDIANS_SERVER_CREDENTIAL||'','base64').toString()).project_id;
    return project==='dartsapp2026'?databaseUrl:null;
  }catch{return null}
}
let authToken:{value:string;until:number}|undefined,authPending:Promise<string>|undefined;
async function token(){
  if(authToken&&authToken.until>Date.now())return authToken.value;
  if(!authPending)authPending=(async()=>{
    services();
    const credential=getApp().options.credential;
    if(!credential)throw Error('Database credentials unavailable');
    const result=await credential.getAccessToken();
    authToken={value:result.access_token,until:Date.now()+Math.max(0,result.expires_in-60)*1000};
    return authToken.value;
  })().finally(()=>{authPending=undefined});
  return authPending;
}
export async function privateRealtimeResponse(path:string,method='GET',data?:object,query='',extra:Record<string,string>={}){
  const url=viewerDatabaseUrl();if(!url)throw Error('Viewer database unavailable');
  return fetch(url+'/'+path+'.json'+query,{method,headers:{...extra,Authorization:'Bearer '+await token(),'Content-Type':'application/json'},
    ...(data!==undefined?{body:JSON.stringify(data)}:{}),cache:'no-store',signal:AbortSignal.timeout(8000)});
}
export async function privateRealtime(path:string,method='GET',data?:object,query=''){
  const response=await privateRealtimeResponse(path,method,data,query);
  if(!response.ok)throw Error('Viewer database unavailable');
  return response.status===204?null:response.json();
}

export async function recordViewer(id:string,scope:string,leave:boolean,now=Date.now()){
  const bucket=viewerBucket(now);
  if(leave){
    // Remove the exact ephemeral session from the only buckets that can count.
    const updates=Object.fromEntries(viewerBuckets(now).map(n=>[n+'/'+id,null]));
    await privateRealtime(root,'PATCH',updates,'?print=silent');
  }else await privateRealtime(root+'/'+bucket+'/'+id,'PUT',{scope,at:now},'?print=silent');
}

let cached:{counts:ViewerCounts;until:number}|undefined,pending:Promise<ViewerCounts>|undefined,lastCleanup=0;
export function viewerCounts(){
  if(cached&&cached.until>Date.now())return Promise.resolve(cached.counts);
  if(!pending)pending=(async()=>{
    const now=Date.now(),buckets=viewerBuckets(now);
    const records=await Promise.all(buckets.map(n=>privateRealtime(root+'/'+n)));
    const counts=countViewers(records,Date.now());
    cached={counts,until:Date.now()+12000};
    if(now-lastCleanup>300000){
      lastCleanup=now;
      // No historical viewer log: clean up minute buckets that cannot count anymore.
      try{
        const keys=await privateRealtime(root,'GET',undefined,'?shallow=true');
        const stale=Object.keys(keys||{}).filter(k=>/^\d+$/.test(k)&&Number(k)<buckets[2]).slice(0,60);
        if(stale.length)await privateRealtime(root,'PATCH',Object.fromEntries(stale.map(k=>[k,null])),'?print=silent');
      }catch{/* The next maintenance window can retry; already-expired sessions never count. */}
    }
    return counts;
  })().finally(()=>{pending=undefined});
  return pending;
}
