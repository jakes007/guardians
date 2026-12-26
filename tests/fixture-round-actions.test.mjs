import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Active singles and doubles place the public actions first and keep Finish round last',()=>{
  const shared=read('app/admin/fixtures/public-actions.tsx');
  assert.match(shared,/visible\?'Remove public fixtures':'Publish to public schedule'/);
  assert.match(shared,/onClick=\{\(\)=>change\(!visible\)\}/);
  assert.match(shared,/visible&&<Link href=\{'\/board\/'\+id\+'\/fixtures'\}/);
  for(const [name,condition] of [['editor.tsx','finishActions'],['doubles-live-editor.tsx','live']]){
    const code=read('app/admin/fixtures/'+name);
    const begin=code.indexOf('{'+condition+'&&publicActions}');
    const finish=code.indexOf('fixture-round-finish',begin);
    const inactive=code.indexOf('{!'+condition+'&&publicActions}',finish);
    assert.ok(begin>=0&&finish>begin&&inactive>finish,name);
    assert.match(code,/finishRound\(id,/);
    assert.match(code,/fixture-head-actions fixture-live-actions/);
  }
  const css=read('app/admin/fixtures/fixtures.css');
  assert.match(css,/fixture-head-actions\.fixture-live-actions\{display:grid;width:100%;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/fixture-live-actions>:is\(\.fixture-round-finish,\.fixture-save-live\)\{grid-column:1\/-1\}/);
  assert.match(css,/fixture-live-actions:has\(\.fixture-action-link\)\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
});
