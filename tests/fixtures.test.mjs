import test from 'node:test';
import assert from 'node:assert/strict';
import {matches,preservePairs,makeRound,groups,schedule,standings,fixtureLegTotals,bracket,validPlan,correctedResults} from '../lib/fixtures.ts';

test('all supported field sizes have complete schedules and valid byes',()=>{
  for(let n=2;n<=64;n++){
    const ids=Array.from({length:n},(_,i)=>String(i+1));
    const matches=schedule(ids,0);
    assert.equal(matches.length,n*(n-1)/2);
    assert.equal(new Set(matches.map(m=>[m.a,m.b].sort().join(':'))).size,matches.length);
    for(const kind of ['Knockout','Double elimination']){
      const r=makeRound(ids,kind);
      const scores=Object.fromEntries(Array.from({length:128},(_,i)=>['k'+i,{a:1,b:0}]));
      const list=bracket(r,scores);
      assert.equal(list.length,(n-1)*(kind==='Knockout'?1:2));
      assert(list.every(m=>m.a&&m.b&&m.a!==m.b));
    }
  }
});
test('approved matrix order and configured points',()=>{
  const ids=['A','B','C','D'],r=makeRound(ids),list=schedule(ids,0);
  assert.deepEqual(list.map(m=>[m.a,m.b].sort().join('')),['AB','CD','AC','BD','AD','BC']);
  const rows=standings({...r,points:true,win:5},ids,list,{'0-0':{a:2,b:1}});
  assert.equal(rows[0].id,'A');assert.equal(rows[0].points,5);
  assert.equal(rows[3].lost,2);
  assert.deepEqual(groups({...r,groups:2}),[['A','B'],['C','D']]);
  const plan={name:'Test',details:'',boards:[1],rounds:[r],guests:{},season:[],excluded:[]};
  assert(validPlan(plan,ids));assert(!validPlan({...plan,boards:[]},ids));
});
test('manual advancement waits and double elimination resets after a lower bracket win',()=>{
  const r=makeRound(['a','b','c','d'],'Knockout');
  const scores={k0:{a:1,b:0},k1:{a:1,b:0}};
  assert.equal(bracket({...r,auto:false},scores)[2].a,'');
  assert.equal(bracket({...r,auto:false},scores,{k0:'a'})[2].a,'a');
  assert.equal(bracket(makeRound(['a','b'],'Double elimination'),{...scores,k1:{a:0,b:1}}).length,3);
})

test('completed corrections require full, legal scores and preserve zero averages',()=>{
  const round=makeRound(['a','b']);
  const scores={'0-0':{a:1,b:0}};
  assert.equal(correctedResults(round,scores,{'0-0':{a:0,b:1,avgA:0}}).error,'');
  for(const change of [{},{'0-0':{a:2,b:0}},{'0-0':{a:1,b:0,avgB:181}},{...scores,extra:{a:0,b:1}}])
    assert.ok(correctedResults(round,scores,change).error);
});
test('completed knockout results cannot migrate to other players',()=>{
  for(const auto of [true,false]){
    const round={...makeRound(['a','b','c','d'],'Knockout'),auto};
    const win={a:1,b:0},loss={a:0,b:1},scores={k0:win,k1:win,k2:win};
    assert.ok(correctedResults(round,scores,{...scores,k0:loss}).error);
    const final=correctedResults(round,scores,{...scores,k2:loss});
    assert.equal(final.error,'');
    assert.equal(final.manual.k2,auto?undefined:'b');
  }
});

test('rescheduling one group preserves opponents, scores and match IDs',()=>{
  const before={...makeRound(['a','b','c','d','e','f']),groups:2};
  const prior=matches(before);
  const results={[prior[0].key]:{a:1,b:0}};
  const after=preservePairs(before,{...before,order:['c','a','b','g','d','e','f'],sizes:[4,3]},results);
  const list=matches(after,results);
  assert.equal(new Set(list.map(m=>m.key)).size,9);
  for(const {a,b,key} of prior)assert(list.some(m=>m.key===key&&m.a===a&&m.b===b));
  const disabled=matches({...after,disabled:[prior[0].a]},results);
  assert.deepEqual(disabled.filter(m=>[m.a,m.b].includes(prior[0].a)).map(m=>m.key),[prior[0].key]);
});

test('display legs include active matches, undo and final results exactly once',()=>{
  const ids=['A','B','C','D'],r=makeRound(ids),list=matches(r);
  const completed=list.find(m=>m.a==='A'&&m.b==='B'||m.a==='B'&&m.b==='A');
  const playing=list.find(m=>m.a==='A'&&m.b==='C'||m.a==='C'&&m.b==='A');
  const other=list.find(m=>m.a==='B'&&m.b==='D'||m.a==='D'&&m.b==='B');
  const score=(m,id,a,b)=>m.a===id?{a,b}:{a:b,b:a};
  const results={[completed.key]:score(completed,'A',3,1)};
  const live={[playing.key]:score(playing,'A',2,1),[other.key]:score(other,'B',0,2)};
  const official=standings(r,ids,list,results);
  assert.deepEqual(fixtureLegTotals(list,results,live),{A:{won:5,lost:2},B:{won:1,lost:5},C:{won:1,lost:2},D:{won:2,lost:0}});
  assert.equal(official.find(row=>row.id==='A').won,3);
  assert.equal(official.find(row=>row.id==='C').w,0);
  live[playing.key]=score(playing,'A',1,1);
  assert.deepEqual(fixtureLegTotals(list,results,live).A,{won:4,lost:2});
  const final={...results,[playing.key]:score(playing,'A',3,1)};
  assert.deepEqual(fixtureLegTotals(list,final,live).A,{won:6,lost:2});
  assert.deepEqual(fixtureLegTotals(list,final,{}).A,{won:6,lost:2});
});
