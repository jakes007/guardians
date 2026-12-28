import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRound,matches} from '../lib/fixtures.ts';
import {applyCommand,fromVisits,matchTons,newGame,replayVisits,tally} from '../lib/scoring.ts';

const r={...makeRound(['a','b']),game:501,legs:2};
const m=matches(r)[0];
const visit=(g,value,darts=0,round=r)=>applyCommand(g,{type:'visit',index:g.visits.length,value,darts},round,m);

test('tons count accepted 100+, including 140s/180s, once per side; edits and undo recalculate',()=>{
  let g=visit(visit(visit(newGame(),180),99),140);
  assert.deepEqual(matchTons(g),[2,0]);
  g=applyCommand(g,{type:'visit',index:1,value:100,darts:0},r,m);
  assert.deepEqual(matchTons(g),[2,1]);
  g=applyCommand(g,{type:'undo'},r,m);
  assert.deepEqual(matchTons(g),[1,1]);
  g=applyCommand(g,{type:'undo'},r,m);
  assert.deepEqual(matchTons(g),[1,0]);
  assert.deepEqual(matchTons(newGame()),[0,0]);
});

test('prior tons persist across next leg, reload, full replay, and swap without altering scoring',()=>{
  const commands=[180,100,140,99,141,0,40].map((value,index)=>({type:'visit',index,value,darts:index===6?1:0}));
  commands.push({type:'next'},...([180,100,140,0,141,0,40].map((value,index)=>({type:'visit',index,value,darts:index===6?1:0}))));
  let g=newGame();
  for(let i=0;i<commands.length;i++){
    g=applyCommand(g,commands[i],r,m);
    if(i===6)assert.deepEqual(matchTons(g),[3,1]);
    if(i===7){assert.deepEqual(g.priorTons,[3,1]);assert.deepEqual(matchTons(JSON.parse(JSON.stringify(g))),[3,1]);}
  }
  assert.deepEqual(tally(g,r,m).legs,[1,1]);
  assert.deepEqual(matchTons(g),[4,4]);
  const legs=replayVisits(commands.map((cmd,i)=>({...cmd,at:i,version:i})),r,m);
  const replay=fromVisits(legs,r,m);
  assert.deepEqual(matchTons(replay.game),matchTons(g));
  assert.deepEqual(replay.score,tally(g,r,m));
  let next=applyCommand(g,{type:'next'},r,m);
  next=visit(next,100);assert.deepEqual(matchTons(next),[5,4]);
  const swapped=applyCommand(next,{type:'swap'},r,m);
  assert.deepEqual(matchTons(swapped),[4,5]);
  const swappedReplay=fromVisits(replayVisits([...commands,{type:'next'},{type:'visit',index:0,value:100,darts:0},{type:'swap'}].map((cmd,i)=>({...cmd,at:i,version:i})),r,m),r,m);
  assert.deepEqual(matchTons(swappedReplay.game),matchTons(swapped));
});

test('doubles count entire side; unknown legacy prior legs remain unavailable through next leg',()=>{
  const d={...r,doubles:true};
  let g=applyCommand(newGame(),{type:'lineup',first:[1,0],starter:1},d,m);
  g=visit(visit(visit(g,180,0,d),100,0,d),140,0,d);
  assert.deepEqual(matchTons(g),[1,2]);
  const legacy={...newGame(),legs:[1,0],starter:1,points:[501,300],darts:[15,15]};
  assert.equal(matchTons(legacy),null);
  let end=legacy;
  for(const value of [180,0,140,0,141,0])end=visit(end,value);
  end=visit(end,40,1);
  assert.equal(matchTons(end),null);
  const next=applyCommand(end,{type:'next'},r,m);
  assert.equal(matchTons(next),null);
  assert.equal(matchTons({...newGame(),priorTons:[1,-1]}),null);
});
