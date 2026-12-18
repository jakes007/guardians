import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRound,groups,schedule,standings,bracket,validPlan} from '../lib/fixtures.ts';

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
