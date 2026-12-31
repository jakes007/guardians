import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('Member Subs and Wine share responsive balance rows; bank shares the summary',()=>{
 const ledger=source('app/admin/finance/ledger.tsx'),component=source('app/admin/finance/member-balances.tsx'),css=source('app/admin/finance/member-balances.css');
 assert.match(ledger,/<MemberBalanceSummary members=\{members\}/);
 assert.match(ledger,/!bank&&<MemberBalances members=\{members\} ready=\{data\?\.period===period\} onStatement=\{showStatement\} wine=\{wine\}/);
 assert.match(component,/wine\?\['Player','Charged','Paid','Due'\]/);
 assert.match(component,/sum\.subs\+=p\.charged-additional;sum\.additional\+=additional;sum\.paid\+=p\.paid;sum\.outstanding\+=Math\.max\(0,p\.due\)/);
 assert.match(component,/onStatement\(p\.id\)/);assert.match(component,/role="table"/);assert.match(component,/scope="row"/);
 assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);assert.match(css,/@container\(max-width:600px\)/);
 assert.match(css,/@container\(max-width:640px\)\{\s*[^{}]+member-balances-table\{display:block/);assert.match(css,/tbody th:first-child\{grid-column:1\/-1/);
 assert.match(css,/subs-books\{grid-template-columns:minmax\(0,1fr\)/);assert.match(component,/PAGE_SIZE=5/);assert.match(component,/filtered=members\.filter/);assert.match(component,/role="progressbar"/);assert.match(component,/Hide summary amounts/);assert.doesNotMatch(component,/accountsData|fetch\(|firestore/);assert.match(ledger,/list\.slice\(0,wine\?2:1\)/);
});

test('Member Subs extends decorative artwork behind foreground content and focuses compact due balances',()=>{
 const component=source('app/admin/finance/member-balances.tsx'),css=source('app/admin/finance/member-balances.css');
 assert.match(component,/guardian-plumed-full\.webp/);assert.match(css,/member-balance-summary\{[^}]*overflow:visible/);
 assert.match(css,/subs-knight-art\{[^}]*pointer-events:none/);assert.match(css,/subs-knight-art\{[^}]*mask-image:linear-gradient/);
 assert.match(css,/member-balance-due\{grid-column:1\/-1;display:flex;justify-content:center/);assert.match(css,/member-balance-due strong\{font-size:clamp\(20px/);
 assert.match(css,/subs-recent \.book-row\{[^}]*row-gap:2px/);
});


test('Wine Bill retains its no-opening column and both new pages have distinct artwork',()=>{
 const ledger=source('app/admin/finance/ledger.tsx'),component=source('app/admin/finance/member-balances.tsx'),dashboard=source('app/admin/dashboard.tsx');
 assert.match(component,/wine\?\['Player','Charged','Paid','Due'\]:\['Player','Opening','Subs','Extra','Paid','Due'\]/);
 assert.match(component,/wine\?\(\[\['Charged',p.charged\],\['Paid',p.paid\]\]/);
 assert.match(component,/guardian-slotted-full\.webp/);assert.match(component,/guardian-folded\.webp/);assert.match(component,/guardian-folded-640\.webp/);
 assert.match(ledger,/Bank transactions/);assert.match(ledger,/Transaction direction/);
 assert.match(dashboard,/financeSection\?'finance-ledger-main'/);
});
