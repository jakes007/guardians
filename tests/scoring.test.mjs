import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand,newGame,routes,tally} from '../lib/scoring.ts';
import {makeRound,matches} from '../lib/fixtures.ts';

const round={...makeRound(['a','b']),game:101};
const match=matches(round)[0];
function visit(game,value,darts=0,r=round){
  return applyCommand(game,{type:'visit',value,darts,index:game.visits.length},r,match);
}
test('edits, busts, checkout darts, undo and the next leg',()=>{
  const r={...round,legs:2};
  let game=visit(visit(newGame(),45),0);
  game=applyCommand(game,{type:'visit',index:0,value:61,darts:0},r,match);
  assert.throws(()=>visit(game,39));
  assert.throws(()=>visit(game,40));
  const finished=visit(game,40,1,r);
  assert.deepEqual(tally(finished,r,match).averages,[75.75,0]);
  assert.deepEqual(applyCommand(finished,{type:'undo'},r,match),game);
  const next=applyCommand(finished,{type:'next'},r,match);
  assert.equal(next.starter,1);
  assert.deepEqual(next.legs,[1,0]);
  assert.equal(tally(visit(visit(next,0),101,2,r),r,match).finished,true);
});
test('double in and double out are enforced for each player',()=>{
  const r={...round,doubleIn:true};
  assert.throws(()=>visit(newGame(),1,0,r));
  assert.throws(()=>visit(newGame(),180,0,{...r,game:501}));
  const game=visit(visit(newGame(),0,0,r),0,0,r);
  assert.throws(()=>visit(game,101,2,r));
  assert.equal(tally(visit(game,101,3,r),r,match).winner,0);
  assert.equal(routes(170)[3].join(' '),'T20 T20 Bull');
  assert.deepEqual(routes(169),{});
});
test('stage settings and draw limits are used',()=>{
  const knockout=makeRound(['a','b'],'Knockout');
  knockout.stages[0]={name:'Final',legs:5,best:true};
  const game={...newGame(),legs:[2,0]};
  assert.equal(tally(game,knockout,matches(knockout)[0]).finished,false);
  const r={...round,legs:2,draw:true};
  assert.equal(tally(visit({...newGame(),legs:[0,1]},101,2,r),r,match).draw,true);
});
