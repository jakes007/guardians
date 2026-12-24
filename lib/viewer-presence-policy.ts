import {createHmac,timingSafeEqual} from 'node:crypto';

export const viewerHeartbeatMs=45000;
export const viewerExpiryMs=90000;
export const viewerCountRefreshMs=15000;
export const viewerBucket=(now:number)=>Math.floor(now/60000);
export const viewerBuckets=(now:number)=>[viewerBucket(now),viewerBucket(now)-1,viewerBucket(now)-2];
export const validViewerId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
export const validScope=(scope:unknown):scope is string=>typeof scope==='string'&&(scope==='overview'||/^[a-f0-9]{20}-[a-z0-9-]{1,60}$/i.test(scope));
const sign=(payload:string,key:Buffer)=>createHmac('sha256',key).update('guardians-viewer-v1:').update(payload).digest('base64url');

export function issueViewerTicket(scopes:string[],key:Buffer,now=Date.now()){
  if(key.length!==32)return null;
  const allowed=[...new Set(scopes.filter(validScope))].slice(0,60);
  if(!allowed.length)return null;
  const payload=Buffer.from(JSON.stringify([now+180000,...allowed])).toString('base64url');
  return payload+'.'+sign(payload,key);
}
export function verifyViewerTicket(ticket:unknown,scope:unknown,key:Buffer,now=Date.now(),leaving=false){
  if(typeof ticket!=='string'||ticket.length>8192||!validScope(scope)||key.length!==32)return false;
  const parts=ticket.split('.');if(parts.length!==2)return false;
  const [payload,signature]=parts,expected=Buffer.from(sign(payload,key)),actual=Buffer.from(signature);
  if(actual.length!==expected.length||!timingSafeEqual(expected,actual))return false;
  try{
    const [expires,...allowed]=JSON.parse(Buffer.from(payload,'base64url').toString());
    return Number.isSafeInteger(expires)&&expires>now-(leaving?300000:0)&&expires<=now+180000&&allowed.includes(scope);
  }catch{return false}
}
export type ViewerCounts={total:number;byScope:Record<string,number>};
type Viewer={scope:string;at:number};
export function countViewers(buckets:unknown[],now=Date.now()):ViewerCounts{
  const active=new Map<string,Viewer>();
  for(const bucket of buckets){
    if(!bucket||typeof bucket!=='object'||Array.isArray(bucket))continue;
    for(const [id,v] of Object.entries(bucket)){
      const row=v as Viewer|null;
      if(!validViewerId(id)||!row||!validScope(row.scope)||!Number.isSafeInteger(row.at)||row.at>now||now-row.at>=viewerExpiryMs)continue;
      const previous=active.get(id);if(!previous||previous.at<row.at)active.set(id,row);
    }
  }
  const byScope:Record<string,number>={};
  for(const row of active.values())byScope[row.scope]=(byScope[row.scope]||0)+1;
  return {total:active.size,byScope};
}
