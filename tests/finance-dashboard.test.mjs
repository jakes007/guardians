import test from 'node:test';
import assert from 'node:assert/strict';
import {financeOverview} from '../lib/finance-dashboard.ts';
import {adminDashboardMode,resolveAdminDashboard} from '../lib/admin-dashboard.ts';
import {bankTotals,balances} from '../lib/ledger.ts';
import {summarizeLedger,adjustLedgerSummary,ledgerView} from '../lib/ledger-summary.ts';

const row=(id,day,kind,category,cents,shares={},voided=false)=>({id,day,kind,category,cents,shares,voided,created:Number(id),note:kind,names:{a:'Test A',b:'Test B',c:'Test C',d:'Test D',e:'Test E'}});
const rows=[
 row('1','2026-01-01','Opening balance','Bank',100000),
 row('2','2026-07-09','Subscription','Member subs',0,{a:15000,b:15000,c:15000}),
 row('3','2026-07-18','Payment','Member subs',15000,{a:-15000}),
 row('4','2026-08-01','Payment','Member subs',5000,{b:-5000}),
 row('5','2026-08-03','Opening balance','Member subs',0,{c:-20000}),
 row('6','2026-10-10','Payment','Other',33000),
 row('7','2026-10-11','Expense','Other',-6000),
 row('8','2026-12-01','Wine split','Wine bill',-4500,{d:4500}),
 row('9','2026-12-12','Expense','Other',-99000,{},true),
 row('10','2026-12-14','Payment','Member subs',1000,{e:-1000}),
];
test('finance overview reconciles bank totals, individual dues, assessment counts, and six exact month buckets',()=>{
 const summary=summarizeLedger(rows),o=financeOverview(summary,'2026-12-28'),bank=bankTotals(rows,'');
 assert.deepEqual([o.income,o.expenses,o.balance],bank.slice(1));
 assert.equal(o.outstanding,balances(rows.filter(r=>r.category==='Member subs'),{}).reduce((sum,p)=>sum+Math.max(0,p.due),0));
 assert.deepEqual(o.members,{paid:2,outstanding:1,assessed:3});
 assert.equal(o.bankRecorded,true);
 assert.deepEqual(o.cashFlow.map(m=>[m.month,m.income,m.expenses]),[
  ['2026-07',15000,0],['2026-08',5000,0],['2026-09',0,0],['2026-10',33000,6000],['2026-11',0,0],['2026-12',1000,4500]
 ]);
 const preview=ledgerView(summary,'bank','','',0,{},6),ledger=ledgerView(summary,'bank','','',0,{},24);
 assert.deepEqual(preview.ids,ledger.ids.slice(0,6));assert.deepEqual(preview.bankTotals,ledger.bankTotals);
 adjustLedgerSummary(summary,rows[3],-1);assert.equal(financeOverview(summary,'2026-12-28').outstanding,15000);
});
test('empty ledger is known zero but no assessed members or bank entries; credits cannot net other members',()=>{
 const empty=financeOverview(summarizeLedger([]),'2027-01-01');
 assert.deepEqual(empty.members,{paid:0,outstanding:0,assessed:0});assert.equal(empty.bankRecorded,false);assert.equal(empty.balance,0);
 assert.equal(empty.cashFlow[0].month,'2026-08');assert.equal(empty.cashFlow[5].month,'2027-01');
 const onlyVoid=financeOverview(summarizeLedger([rows[8]]),'2026-12-01');assert.equal(onlyVoid.bankRecorded,false);assert.equal(onlyVoid.expenses,0);
});
test('dashboard preference defaults to club, explicit valid override is temporary and malformed fields fail safe',()=>{
 for(const mode of [null,undefined,'',true,'administrator','FINANCE',{},['finance']])assert.equal(adminDashboardMode(mode),'club');
 assert.equal(adminDashboardMode('finance'),'finance');
 assert.equal(resolveAdminDashboard('finance','club'),'club');
 assert.equal(resolveAdminDashboard('club','finance'),'finance');
 assert.equal(resolveAdminDashboard('finance',['club']),'finance');
 assert.equal(resolveAdminDashboard(undefined,undefined),'club');
});
