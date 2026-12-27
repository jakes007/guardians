// Opt-in local/short test instrumentation only. These are application-operation
// counts, not provider billing (index charges, SDK retries, etc. can differ).
// No names, identifying keys, credentials, payloads or extra database calls.
export type CostScope='board.join'|'board.leave'|'board.live'|'board.open'|'board.visit.batch'|'board.review'|'watch.rebuild'|'admin-boards.rebuild'|'admin.editor-pulse'|'team.roster.save'|'presence.rebuild'|'fixtures-presence.rebuild'|'round.rebuild'|'match-history.rebuild'|'guest.catalog'|'guest.page'|'guest.sync'|'rate-limit';
export type CostEvent={kind:'firestore';scope:CostScope;documentReads:number;queryReads:number;writeAttempts:number;deleteAttempts:number;transactionAttempts:number;outcome:'ok'|'error'}|{kind:'projection';scope:string;outcome:ProjectionOutcome};
export type ProjectionOutcome='hit'|'rebuild'|'fallback'|'contention'|'invalidated-retry'|'oversized'|'source-error';
type Sink=(event:CostEvent)=>void;
const systemSink:Sink=event=>{if(process.env.GUARDIANS_COST_TRACE==='1')console.info('[guardians-cost]',JSON.stringify(event))};
function emit(event:CostEvent,sink:Sink){try{sink(event)}catch{/* telemetry is never on the critical path */}}
export type CostCounter={read:(documents?:number)=>void;query:(documents:number)=>void;write:(documents?:number)=>void;delete:(documents?:number)=>void;attempt:()=>void};
const noop=()=>{};
const disabledCounter:CostCounter=Object.freeze({read:noop,query:noop,write:noop,delete:noop,attempt:noop});
export async function traceCost<T>(scope:CostScope,work:(counter:CostCounter)=>Promise<T>,sink:Sink=systemSink):Promise<T>{
  if(sink===systemSink&&process.env.GUARDIANS_COST_TRACE!=='1')return work(disabledCounter);
  let documentReads=0,queryReads=0,writeAttempts=0,deleteAttempts=0,transactionAttempts=0;
  const counter:CostCounter={read:(n=1)=>{documentReads+=n},query:n=>{queryReads+=Math.max(1,n)},write:(n=1)=>{writeAttempts+=n},delete:(n=1)=>{deleteAttempts+=n},attempt:()=>{transactionAttempts++}};
  let outcome:'ok'|'error'='error';
  try{const value=await work(counter);outcome='ok';return value}
  finally{emit({kind:'firestore',scope,documentReads,queryReads,writeAttempts,deleteAttempts,transactionAttempts,outcome},sink)}
}
const knownScopes=new Set(['watch','presence','fixtures-presence','admin-boards','round','match-history','records','competition','match-total']);
export function traceProjection(key:string,outcome:ProjectionOutcome,sink:Sink=systemSink){
  if(sink===systemSink&&process.env.GUARDIANS_COST_TRACE!=='1')return;
  const category=key.split(':',1)[0];
  emit({kind:'projection',scope:knownScopes.has(category)?category:'other',outcome},sink);
}
