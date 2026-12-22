import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRound,matches,preservePairs,publicSheet} from '../lib/fixtures.ts';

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
