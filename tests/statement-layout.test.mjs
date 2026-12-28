import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('admin and player statements align charges with descriptions and balances below',()=>{
  for(const f of ['app/admin/finance/ledger.tsx','app/player/dashboard.tsx']){
    const source=readFileSync(f,'utf8');
    assert.match(source,/className="[^"]*statement-entry"/);
    assert.match(source,/className="statement-charge-row"[\s\S]*?description[\s\S]*?money\(Math.abs\([^)]+\)\)[\s\S]*?className="statement-balance"/);
  }
  const css=readFileSync('app/globals.css','utf8');
  assert.match(css,/\.statement-charge-row\{display:grid;grid-template-columns:minmax\(0,1fr\) auto;align-items:center/);
  assert.match(css,/\.statement-balance\{display:block;margin:0;text-align:right/);
});
test('additional charges are labeled independently of subscription assessments in each player statement',()=>{
  const admin=readFileSync('app/admin/finance/ledger.tsx','utf8');
  const player=readFileSync('app/player/dashboard.tsx','utf8');
  assert.ok(admin.includes("const heading=r.kind==='Additional charge'?'Additional charge':r.category"));
  assert.ok(player.includes("const heading=description?'Additional charge':r.category"));
});
test('personal statements do not use the generic player flex row and retain a dedicated grid',()=>{
  const player=readFileSync('app/player/dashboard.tsx','utf8');
  const css=readFileSync('app/player/player.css','utf8');
  assert.doesNotMatch(player,/className="row statement-entry"/);
  assert.match(css,/\.member \.statement \.statement-entry\s*\{\s*display:grid;\s*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/\.member \.statement \.statement-entry \.statement-charge-row\s*\{\s*display:grid;\s*grid-template-columns:minmax\(0,1fr\) auto/);
});