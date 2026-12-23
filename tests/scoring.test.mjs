import test from 'node:test';
import assert from 'node:assert/strict';
import {fromVisits,replayVisits,applyCommand,newGame,routes,tally,matchWinner,scoreboardWinner} from '../lib/scoring.ts';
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

test('score swap and visit correction preserve both legs and recalculate totals',()=>{
  const r={...round,legs:2};
  const commands=[{type:'visit',value:101,index:0,darts:3},{type:'next'},
    {type:'visit',value:21,index:0,darts:0},{type:'visit',value:101,index:1,darts:3},{type:'swap'}];
  const legs=replayVisits(commands.map((c,i)=>({...c,version:i,at:i})),r,match);
  const game=commands.reduce((g,c)=>applyCommand(g,c,r,match),newGame());
  assert.deepEqual(fromVisits(legs,r,match).score,tally(game,r,match));
  assert.deepEqual(fromVisits(legs,r,match).score.legs,[0,2]);
  legs[1].visits[0]=60;
  assert.equal(fromVisits(legs,r,match).score.averages[0],60);
  legs[1].visits[0]=181;
  assert.throws(()=>fromVisits(legs,r,match));
});

test('only a completed non-drawn match shows a winner, including corrections',()=>{
  assert.equal(matchWinner([2,0],false),-1);
  assert.equal(matchWinner([2,2],true),-1);
  assert.equal(matchWinner([3,1],true),0);
  assert.equal(matchWinner([1,3],true),1);
  const r={...round,legs:1},game=visit(newGame(),101,2,r);
  const won=tally(game,r,match);
  assert.equal(matchWinner(won.legs,won.finished),0);
  const undone=tally(applyCommand(game,{type:'undo'},r,match),r,match);
  assert.equal(matchWinner(undone.legs,undone.finished),-1);
});

test('scoreboard winner distinguishes checkout, match completion, undo, next leg and draw',()=>{
  const r={...round,legs:2,best:false,draw:false};
  const first=visit(newGame(),101,2,r);
  const outcome=g=>{const s=tally(g,r,match);return scoreboardWinner(s.legs,s.left,g.checkout,s.finished)};
  assert.deepEqual(outcome(first),{player:0,kind:'leg'});
  assert.equal(outcome(applyCommand(first,{type:'undo'},r,match)),null);
  const next=applyCommand(first,{type:'next'},r,match);
  assert.equal(outcome(next),null);
  const win=visit(visit(next,0,0,r),101,2,r);
  assert.deepEqual(outcome(win),{player:0,kind:'match'});
  assert.deepEqual(outcome(applyCommand(win,{type:'swap'},r,match)),{player:1,kind:'match'});
  assert.deepEqual(scoreboardWinner([1,0],[0,80],2,false),{player:0,kind:'leg'});
  assert.deepEqual(scoreboardWinner([1,1],[91,0],2,true),{player:1,kind:'leg'});
  assert.equal(scoreboardWinner([1,1],[101,101],0,true),null);
  assert.deepEqual(scoreboardWinner([2,0],[0,80],0,true),{player:0,kind:'match'});
  assert.equal(scoreboardWinner([1,0],[101,101],0,false),null);
});
