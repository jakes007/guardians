import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

function cssFiles(dir){
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?cssFiles(join(dir,entry.name)):entry.name.endsWith('.css')?[join(dir,entry.name)]:[]);
}
test('shared typography tokens establish semibold controls and open proportional numeric glyphs',()=>{
  const css=readFileSync('app/globals.css','utf8');
  assert.match(css,/--weight-control:\s*600/);
  assert.match(css,/--weight-navigation:\s*550/);
  assert.match(css,/button, input, select, textarea\s*\{[^}]*font-family:\s*var\(--font-body\)/);
  assert.match(css,/button\s*\{\s*font-weight:\s*var\(--weight-control\);\s*text-transform:\s*none/);
  assert.match(css,/\.numeric-data[\s\S]*?font-family:\s*var\(--font-number\)[\s\S]*?font-variant-numeric:\s*lining-nums proportional-nums/);
  for(const path of cssFiles('app')){
    const source=readFileSync(path,'utf8');assert.doesNotMatch(source,/font-variant-numeric:[^;}]*tabular-nums|"tnum"\s+1/,path+' restores the slashed-zero tabular variation');
  }
});
test('Anton is confined to headings and the approved Finance balance and actions',()=>{
  for(const path of cssFiles('app')){
    const source=readFileSync(path,'utf8');
    const matches=[...source.matchAll(/([^{}]+)\{([^{}]*var\(--font-title\)[^{}]*)\}/g)];
    for(const [,selector] of matches){
      const financeDisplay=path===join('app','admin','finance','overview.css')&&
        ['& .finance-balance-value','& .finance-text-link,& .finance-overview-actions a'].includes(selector.trim()) || path===join('app','admin','finance','member-balances.css')&&['.guardian-admin .ledger.subs-ledger .subs-outstanding','.guardian-admin .ledger.subs-ledger .book-actions[data-section=subs] button'].includes(selector.trim());
      assert.ok(financeDisplay||/\bh[123]\b|\.watch-title>span/.test(selector),path+' uses Anton outside a heading: '+selector.trim());
    }
  }
});
