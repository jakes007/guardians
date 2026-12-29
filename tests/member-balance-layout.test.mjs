import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('Member subs has dedicated responsive summary and balance rows without changing the wine and bank views',()=>{
 const ledger=source('app/admin/finance/ledger.tsx'),component=source('app/admin/finance/member-balances.tsx'),css=source('app/admin/finance/member-balances.css');
 assert.match(ledger,/!bank&&!wine\?<MemberBalanceSummary members=\{members\}/);
 assert.match(ledger,/!bank&&!wine&&<MemberBalances members=\{members\} ready=\{data\?\.period===period\} onStatement=\{showStatement\}/);
 assert.match(ledger,/wine&&<article className="glass"><h2>Member balances/);
 assert.match(component,/sum\.subs\+=p\.charged-additional;sum\.additional\+=additional;sum\.paid\+=p\.paid;sum\.outstanding\+=Math\.max\(0,p\.due\)/);
 assert.match(component,/onStatement\(p\.id\)/);assert.match(component,/role="table"/);assert.match(component,/scope="row"/);
 assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);assert.match(css,/@container\(max-width:600px\)/);
 assert.match(css,/tbody th:first-child\{grid-area:1\/1\/2\/4/);
 assert.match(css,/subs-books\{grid-template-columns:minmax\(0,1fr\)/);assert.match(component,/PAGE_SIZE=5/);assert.match(component,/filtered=members\.filter/);assert.match(component,/role="progressbar"/);assert.match(component,/Hide summary amounts/);assert.doesNotMatch(component,/accountsData|fetch\(|firestore/);assert.match(ledger,/list\.slice\(0,1\)/);
});
