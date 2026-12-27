import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(name,ctx,next){if(name==='../lib/live-change-policy')return next(name+'.ts',ctx);return next(name,ctx)}});
const {LiveReadGate}=await import('../app/live-read-gate.ts');
hook.deregister();

test('an unchanged two-second spectator feed reconciles only once per 15 seconds',async()=>{
 let time=0,reads=0;const gate=new LiveReadGate(async()=> 'initial',()=>time);
 for(time=0;time<3600000;time+=2000){const ticket=await gate.check(15000);if(ticket){reads++;gate.success(ticket)}}
 assert.equal(reads,225);assert(reads<1800/7);
});
test('changes are seen at the next tick and missed signals reconcile',async()=>{
 let time=0,version='initial';const gate=new LiveReadGate(async()=>version,()=>time);
 const first=await gate.check();assert(first);gate.success(first);time=2000;assert.equal(await gate.check(),null);
 version='new';const next=await gate.check();assert(next);
 version='newer';gate.success(next);time=4000;const later=await gate.check();assert.equal(later.version,'newer');gate.success(later);
 time=12000;version=null;assert.equal(await gate.check(),null);time=19000;assert(await gate.check());
});
test('failure backs off and a deliberate refresh can recover immediately',async()=>{
 let time=0,reads=0;const gate=new LiveReadGate(async()=>{reads++;return 'initial'},()=>time);
 assert(await gate.check());gate.failure();time=2000;assert.equal(await gate.check(),null);assert.equal(reads,1);
 const forced=await gate.check(15000,true);assert(forced);gate.success(forced);time=4000;assert.equal(await gate.check(),null);
});
test('a four-hour competition simulation signals score changes, saving repeated unchanged reads',async()=>{
 let time=0,watch=0,admin=0;const sample=async()=>String(Math.floor(time/15000));
 const a=new LiveReadGate(sample,()=>time),b=new LiveReadGate(sample,()=>time);
 for(time=0;time<4*3600000;time+=500){if(time%2000===0){const t=await a.check();if(t){watch++;a.success(t)}}if(time%2500===0){const t=await b.check();if(t){admin++;b.success(t)}}}
 assert(watch<=1100&&admin<=1100);console.log({watch,admin,oldWatch:7200,oldAdmin:5760});
});
