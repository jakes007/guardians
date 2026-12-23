import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(path,'utf8');
test('fixture and draft use the same centered deletion controls and safe cancel',()=>{
  const singles=read('app/admin/fixtures/editor.tsx'),draft=read('app/admin/fixtures/team-draft-editor.tsx'),shared=read('app/admin/fixtures/delete-confirmation.tsx'),css=read('app/admin/fixtures/delete-confirmation.css');
  for(const source of [singles,draft]){assert.ok(source.includes('fixture-delete-confirm'));assert.ok(source.includes('<DeleteConfirmation '))}
  assert.ok(shared.includes('className="delete-confirm-cancel" autoFocus'));
  assert.ok(shared.includes('disabled={busy}'));
  assert.ok(css.includes('justify-content:center;text-align:center;min-height:44px'));
  assert.ok(draft.includes('onCancel={e=>{e.preventDefault();if(!busy)'));
});
test('team register creation remains in the picker and shares the roster editor',()=>{
  const picker=read('app/admin/team-roster-picker.tsx'),register=read('app/admin/teams/team-register.tsx'),editor=read('app/admin/teams/roster-editor.tsx');
  assert.ok(!picker.includes('target="_blank"')&&!picker.includes('href="/admin/teams"'));
  assert.ok(picker.includes('<RosterEditor roster={editing?'));assert.ok(picker.includes('initialKind={kind}'));
  assert.ok(register.includes('<RosterEditor roster={editor}'));
  assert.ok(picker.includes("setSelected(next);setTab('competition')"));
  assert.ok(picker.includes('registerButton.current?.focus'));
  assert.ok(editor.includes('Date.now()-playerRead.current<60000'));
  assert.ok(editor.includes("if(tab==='registered')loadPlayers()"));
});
test('pressed interaction keeps rounded geometry and reduced motion',()=>{
  const css=read('app/globals.css');
  assert.ok(css.includes('--press-radius: 10px'));
  assert.ok(css.includes('--press-inset: inset'));
  assert.ok(css.includes('not(:disabled,[aria-disabled=true]):active'));
  assert.ok(css.includes('transform:none!important'));
  assert.ok(read('app/admin/team-roster-picker.css').includes('box-shadow:var(--press-inset)'));
});
