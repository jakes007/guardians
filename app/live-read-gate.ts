// Per-tab shared, tiny RTDB change check. Never cache private snapshots here.
export type ReadTicket={version:string|null};
type Sample=()=>Promise<string|null>;
let recent:{version:string|null;until:number}|undefined,pending:Promise<string|null>|undefined;
export function sampleLiveChange():Promise<string|null>{
  if(recent&&recent.until>Date.now())return Promise.resolve(recent.version);
  if(!pending)pending=(async()=>{
    try{
      const response=await fetch('/api/live-change',{signal:AbortSignal.timeout(1500)});
      if(!response.ok)throw Error();
      const {version}=await response.json();
      return typeof version==='string'&&(version==='initial'||/^[a-f0-9-]{36}$/.test(version))?version:null;
    }catch{return null}
  })().then(version=>{recent={version,until:Date.now()+(version===null?5000:750)};return version}).finally(()=>{pending=undefined});
  return pending;
}
// Always load initially, on explicit refresh, or after a bounded reconciliation window.
// A signal commits only after an authoritative read succeeds; a changed signal during
// that read will therefore be observed on the following tick. Errors back off.
export class LiveReadGate{
  private lastRead:number|null=null;
  private version:string|null=null;
  private failures=0;
  private retryAt=0;
  private sample:Sample;private now:()=>number;
  constructor(sample:Sample=sampleLiveChange,now:()=>number=Date.now){this.sample=sample;this.now=now}
  async check(maxAge=15000,force=false):Promise<ReadTicket|null>{
    if(!force&&this.now()<this.retryAt)return null;
    const version=await this.sample();
    if(force||this.lastRead===null||this.now()-this.lastRead>=maxAge||version!==null&&version!==this.version)return {version};
    return null;
  }
  success(ticket:ReadTicket){this.lastRead=this.now();this.version=ticket.version;this.failures=0;this.retryAt=0}
  failure(){this.failures++;this.retryAt=this.now()+Math.min(60000,2500*2**Math.min(this.failures,5))}
}
