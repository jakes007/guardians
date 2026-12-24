import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
const hooks=registerHooks({resolve(p,c,next){return next(p==='./scoring'?'./scoring.ts':p,c)}});
const {advance,finished,reachable,checkVisit,remaining,practiceTargets}=await import('../lib/practice.ts');
hooks.deregister();
const shot=(points,darts=3)=>({points,darts});
const visits=[shot(100),shot(31),shot(40,1)];
test('171 closes on a double in up to nine darts',()=>{
 assert.equal(remaining(171,visits),0);
 assert(finished(171,visits));
 assert(finished(171,[shot(1),shot(170)]));
 assert(!finished(171,[shot(171)]));
 assert(!finished(171,[shot(1),shot(170,2)]));
 assert(!finished(171,[shot(0),...visits]));
 assert.throws(()=>checkVisit(171,170));
 assert.throws(()=>checkVisit(171,179));
 assert.doesNotThrow(()=>checkVisit(171,0));
});
test('only one board can win a target and stale submissions cannot skip the next',()=>{
 const start={target:171,winner:0,wins:[0,0,0],expires:999};
 const next=advance(start,171,2,visits);
 assert.equal(next.target,182);
 assert.deepEqual(next.wins,[0,1,0]);
 assert.equal(advance(next,171,1,visits),next);
 assert.equal(advance(next,182,3,[shot(142),shot(40,1)]).target,193);
 assert.equal(start.target,171);
 assert.equal(reachable(512),true);
 assert.equal(reachable(523),false);
 assert.equal(reachable(534),false);
});

test('local practice can select exactly the contiguous reachable eleven-point rungs',()=>{
 assert.equal(practiceTargets.length,32);assert.equal(practiceTargets[0],171);assert.equal(practiceTargets.at(-1),512);
 assert.ok(practiceTargets.every((target,index)=>target===171+index*11&&reachable(target)));
 assert.equal(reachable(practiceTargets.at(-1)+11),false);
});
