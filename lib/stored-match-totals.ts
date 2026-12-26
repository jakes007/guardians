import {createHash} from 'node:crypto';
import {gameStats,type Throws} from './club-results';
import type {Match,Round,Result} from './fixtures';
type Stored={fingerprint:string;stats:Throws[]};
const stable=(value:unknown):unknown=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable((value as Record<string,unknown>)[k])])):value;
function fingerprint(r:Round,m:Match,result:Result){return createHash('sha256').update(JSON.stringify(stable(['v1',r,m.key,m.a,m.b,m.stage,result]))).digest('hex')}
export function confirmedTotals(raw:unknown,r:Round,m:Match,result:Result):Throws[]|undefined{
 const s=raw as Stored|undefined;return s?.fingerprint===fingerprint(r,m,result)&&Array.isArray(s.stats)&&s.stats.length===2?s.stats:undefined;
}
export function summarizeMatch(log:Parameters<typeof gameStats>[0],r:Round,m:Match,result:Result):Stored|null{
 const stats=gameStats(log,r,m,result);return stats?{fingerprint:fingerprint(r,m,result),stats}:null;
}
// Never risk hitting Firestore's document size limit to save a read. Older or
// very large rounds keep the original on-demand log calculation.
export function storeBoundedMatchTotal(existing:Record<string,Stored>,key:string,summary:Stored,round:unknown){
 const next={...existing,[key]:summary};
 return Buffer.byteLength(JSON.stringify(next),'utf8')<=120000&&Buffer.byteLength(JSON.stringify(round),'utf8')+Buffer.byteLength(JSON.stringify(next),'utf8')<=500000?next:existing;
}
