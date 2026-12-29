import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const dock=readFileSync('app/admin/quick-dock.tsx','utf8'),css=readFileSync('app/admin/quick-dock.css','utf8'),ledger=readFileSync('app/admin/finance/ledger.tsx','utf8');
test('curved mobile dock has three category choices and preserves all seven create paths',()=>{
 assert.ok(dock.includes('quick-dock-shape'));assert.ok(css.includes('repeat(5,minmax(0,1fr))'));
 for(const label of ['Member subs','Wine bill','Finance','Record payment','Charge subs','Additional charge','Split bill','Add expense'])assert.ok(dock.includes(label),label);
 assert.ok(dock.includes('prefetch={false}'));assert.ok(dock.includes('aria-haspopup="dialog"'));
 assert.ok(css.includes('calc(var(--order)*42ms)'));assert.ok(css.includes('calc((2 - var(--order))*42ms)'));assert.ok(css.includes('blur(2.5px)'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
});
test('fan and category changes are local; final form reuses ledger and names',()=>{
 assert.ok(dock.includes("next.kind==='Expense'?{}:source?.current?.names??await financeQuickActionNames()"));
 assert.ok(dock.includes('quick={{operation:choice.kind,names,onClose:backToActions,onSaved:saved}}'));
 assert.doesNotMatch(dock,/accountsData\(|postEntry\(/);
 assert.ok(ledger.includes('if(quick){open(quick.operation);return}'));
 assert.ok(ledger.includes('if(quick){dialog.current?.close();quick.onSaved();return}'));
 assert.ok(ledger.includes('if(!source||quick||!data)return;'));
 assert.ok(ledger.includes('await postEntry(normalized)'));
});
