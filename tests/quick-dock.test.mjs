import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const dock=readFileSync('app/admin/quick-dock.tsx','utf8'),css=readFileSync('app/admin/quick-dock.css','utf8'),ledger=readFileSync('app/admin/finance/ledger.tsx','utf8');
test('curved mobile dock has three category choices and preserves all seven create paths',()=>{
 assert.ok(dock.includes('quick-dock-shape'));assert.ok(css.includes('repeat(5,minmax(0,1fr))'));
 for(const label of ['Member subs','Wine bill','Finance','Record payment','Charge subs','Additional charge','Split bill','Add expense'])assert.ok(dock.includes(label),label);
 assert.ok(dock.includes('prefetch={false}'));assert.ok(dock.includes('aria-haspopup="dialog"'));
 assert.ok(dock.includes('M0 100 A100 100 0 0 1 200 100'));assert.ok(dock.includes('starts=[initial,left,top]'));assert.ok(dock.includes('a.reverse()'));assert.ok(css.includes('var(--fan-radius) * 2'));assert.ok(css.includes('blur(2.5px)'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));assert.ok(css.includes('translate:-50% 0;transform:none!important;scale:1!important'));
});
test('fan and category changes are local; final form reuses ledger and names',()=>{
 assert.ok(dock.includes("next.kind==='Expense'?{}:source?.current?.names??await financeQuickActionNames()"));
 assert.ok(dock.includes('quick={{operation:choice.kind,names,onClose:backToActions,onSaved:saved,origin:'));assert.ok(ledger.includes('entryMotion.current=el.animate'));assert.ok(ledger.includes('quick.onPresented()'));assert.ok(ledger.includes('animation.reverse()'));
 assert.doesNotMatch(dock,/accountsData\(|postEntry\(/);
 assert.ok(ledger.includes('if(quick){open(quick.operation);return}'));
 assert.ok(ledger.includes('if(quick){dialog.current?.close();quick.onSaved();return}'));
 assert.ok(ledger.includes('if(!source||quick||!data)return;'));
 assert.ok(ledger.includes('await postEntry(normalized)'));
});

test('quick actions rest inside a closed rim and lift before the fan opens',()=>{
  assert.ok(dock.includes('data-raised={visible||undefined}'));
  assert.ok(dock.includes('fanDelay.current=LIFT_MS-HANDOFF_MS'));
  assert.ok(dock.includes('fanDelay.current=0'));
  assert.ok(dock.includes('elapsed-fanDelay.current-HANDOFF_MS'));
  assert.ok(css.includes('translate:-50% calc(-1 * var(--quick-lift))'));
  assert.ok(css.includes('[data-raised]>.quick-dock-shape path'));
  const rest=dock.match(/quick-dock-shape[^>]*><path d="([^"]+)"/)[1];
  const raised=css.match(/d:path\("([^"]+)"\)/)[1];
  assert.equal(rest.replace(/[^A-Z]/g,''),raised.replace(/[^A-Z]/g,''),'rim paths must be interpolable');
  assert.notEqual(rest,raised);
});

test('reduced motion preserves a short reversible category sequence without movement',()=>{
  const soft=dock.slice(dock.indexOf('function animateSoftFan'),dock.indexOf('// Every icon travels'));
  assert.ok(soft.includes('opacity:0,offset:i*.23'));
  assert.ok(soft.includes('opacity:1,offset:i*.23+.54'));
  assert.doesNotMatch(soft,/transform|translate|scale|rotate/);
  assert.ok(dock.includes('reducedMotion()?animateSoftFan(fan.current):animateFan'));
  assert.ok(dock.includes('Math.max(delay,SOFT_EXIT_MS)'));
  assert.ok(css.includes('--quick-lift:0px!important'));
  assert.ok(css.includes('transition:opacity .16s ease!important'));
});
