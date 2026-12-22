import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedLayout,previewDraw,groups,emptyDraw,rankedDraw,sourceRound,makeRound,matches,preservePairs,publicSheet} from '../lib/fixtures.ts';

test('public fixtures preserve player sides and boards without player IDs or scorer secrets',()=>{
  const ids=['privateA','privateB','privateC','privateD'];
  const before=makeRound(ids);
  const r=preservePairs(before,makeRound(ids.slice().reverse()),{});
  const [live,done]=matches(r);
  const view=publicSheet(r,{privateA:'Ann',privateB:'Bob',privateC:'Cal',privateD:'Dan',extra:'Hidden'},
    {[done.key]:{a:1,b:0,token:'secret'}},{},{[live.key]:{board:2,owner:'secret',game:'secret'}});
  assert.doesNotMatch(JSON.stringify(view),/private|secret|Hidden/);
  assert.deepEqual(view.claims[live.key],{board:2});
  assert.deepEqual(view.results[done.key],{a:1,b:0});
  assert.deepEqual(matches(view.r,view.results).map(m=>[m.key,view.names[m.a],view.names[m.b]]),
    matches(r).map(m=>[m.key,ids.indexOf(m.a),ids.indexOf(m.b)]).map(([k,a,b])=>[k,['Ann','Bob','Cal','Dan'][a],['Ann','Bob','Cal','Dan'][b]]));
});
test('knockout manual advancement remains visible with anonymous slots',()=>{
  const r={...makeRound(['privateA','privateB','privateC','privateD'],'Knockout'),auto:false};
  const view=publicSheet(r,{privateA:'Ann'},{},{k0:'privateA'},{});
  assert.equal(view.names[matches(view.r,view.results,view.manual).at(-1).a],'Ann');
  assert.doesNotMatch(JSON.stringify(view),/private/);
});

test('empty rounds retain the pool and live seeding uses the latest round robin',()=>{
  const ids=['a','b','c','d'];
  const rr=makeRound(ids),next=emptyDraw(ids,'Round robin'),ko=emptyDraw(ids,'Knockout');
  assert.deepEqual(next.vacant,[0,1,2,3]);
  assert.deepEqual(ko.vacant,[0,1,2,3]);
  assert.equal(sourceRound([rr,next,ko],2),1);
  assert.equal(sourceRound([ko],0),-1);
  const results={'0-0':{a:0,b:1,avgB:70},'0-1':{a:1,b:0,avgA:75}};
  assert.deepEqual(rankedDraw(rr,results,ids).slice(0,2),[matches(rr)[1].a,'b']);
  results['0-0'].avgB=85;
  assert.equal(rankedDraw(rr,results,ids)[0],'b');
  rr.disabled=['b'];
  assert.ok(!rankedDraw(rr,results,ids).includes('b'));
});

test('planned rounds show group sizes, byes and stages without assigned players',()=>{
  for(const kind of ['Round robin','Knockout','Double elimination']){
    const round=makeRound(Array.from({length:7},(_,i)=>'private'+i),kind);
    round.sizes=[3,4];
    round.stages[0].legs=3;
    const layout=plannedLayout(round);
    assert.doesNotMatch(JSON.stringify(layout),/private/);
    const {r,names}=previewDraw(layout);
    assert.deepEqual(groups(r).map(g=>g.length),[3,4]);
    assert.deepEqual(matches(r).map(m=>m.stage),matches(round).map(m=>m.stage));
    assert.equal(r.stages[0].legs,3);
    assert.ok(Object.values(names).every(n=>n==='To be decided'));
  }
});
