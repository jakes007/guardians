import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {liveVersions,liveSignalPatch,clientLiveVersions,stationPresenceIdle} from '../lib/live-change-policy.ts';
const hook=registerHooks({resolve(name,ctx,next){if(name==='../lib/live-change-policy')return next(name+'.ts',ctx);return next(name,ctx)}});
const {LiveReadGate}=await import('../app/live-read-gate.ts');
hook.deregister();
const id=n=>String(n).padStart(8,'0')+'-0000-4000-8000-000000000000';
test('score invalidation does not change presence unless a control mutation requests it',()=>{
 let n=1;
 let row=liveSignalPatch(true,true,()=>id(n++)),before=liveVersions(row);
 row={...row,...liveSignalPatch(false,false,()=>id(n++))};
 assert.notEqual(liveVersions(row).version,before.version);
 assert.equal(liveVersions(row).recordsVersion,before.recordsVersion);
 assert.equal(liveVersions(row).presenceVersion,before.presenceVersion);
 row={...row,...liveSignalPatch(true,false,()=>id(n++))};
 assert.notEqual(liveVersions(row).recordsVersion,before.recordsVersion);
 assert.equal(liveVersions(row).presenceVersion,before.presenceVersion);
 row={...row,...liveSignalPatch(false,true,()=>id(n++))};
 assert.notEqual(liveVersions(row).presenceVersion,before.presenceVersion);
});
test('old signal/API responses remain compatible and malformed values fail closed',()=>{
 assert.deepEqual(liveVersions(null),{version:'initial',recordsVersion:'initial',presenceVersion:'initial'});
 assert.equal(liveVersions({version:id(1)}).presenceVersion,id(1));
 assert.deepEqual(clientLiveVersions({version:id(1)}),{version:id(1),presenceVersion:id(1)});
 assert.equal(clientLiveVersions({version:id(1),presenceVersion:'bad'}),null);
 assert.throws(()=>liveVersions({version:id(1),presence:'bad'}));
});
test('presence-only gates avoid unrelated scoring refreshes while preserving controls and reconciliation',async()=>{
 let time=0,n=1,row=liveSignalPatch(true,true,()=>id(n++));let ordinary=0,presence=0,presenceChanges=0;
 const old=new LiveReadGate(async()=>liveVersions(row).version,()=>time),gate=new LiveReadGate(async()=>liveVersions(row).presenceVersion,()=>time);
 for(time=0;time<3600000;time+=3000){
  row={...row,...liveSignalPatch(false,time===900000||time===1800000,()=>id(n++))};
  if(time%12000!==0)continue;
  const a=await old.check(24000);if(a){ordinary++;old.success(a)}
  const b=await gate.check(24000);if(b){presence++;gate.success(b);if(time===900000||time===1800000)presenceChanges++}
 }
 assert.equal(ordinary,300);assert(presence<=152);assert.equal(presenceChanges,2);
 console.log({presenceRefreshesWithGlobalSignal:ordinary,withPresenceSignal:presence});
});

test('natural station expiry is detected by unchanged presence reconciliation even without a signal',async()=>{
 let time=0;const gate=new LiveReadGate(async()=>id(1),()=>time);const seen=0,responses=[];
 for(time=0;time<=60000;time+=12000){const ticket=await gate.check(24000);if(ticket){responses.push([time,stationPresenceIdle(seen,time)]);gate.success(ticket)}}
 assert.deepEqual(responses,[[0,false],[24000,false],[48000,true]]);
 assert.equal(stationPresenceIdle(1000,45999),false);
 assert.equal(stationPresenceIdle(1000,46000),true);
});
