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