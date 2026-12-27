// Per-tab shared, tiny RTDB change check. Never cache private snapshots here.
import {clientLiveVersions} from '../lib/live-change-policy';
export type ReadTicket={version:string|null};
type Sample=()=>Promise<string|null>;
type Versions=ReturnType<typeof clientLiveVersions>;
let recent:{value:Versions;until:number}|undefined,pending:Promise<Versions>|undefined;
function sampleVersions():Promise<Versions>{
  if(recent&&recent.until>Date.now())return Promise.resolve(recent.value);
  if(!pending)pending=(async()=>{
    try{
      const response=await fetch('/api/live-change',{signal:AbortSignal.timeout(1500)});
      if(!response.ok)throw Error();
      return clientLiveVersions(await response.json());
    }catch{return null}
  })().then(value=>{recent={value,until:Date.now()+(value===null?5000:750)};return value}).finally(()=>{pending=undefined});
  return pending;
}
export async function sampleLiveChange(){return (await sampleVersions())?.version??null}
export async function samplePresenceChange(){return (await sampleVersions())?.presenceVersion??null}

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
