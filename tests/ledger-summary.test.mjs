import test from 'node:test';
import assert from 'node:assert/strict';
import {bankTotals,balances} from '../lib/ledger.ts';
import {summarizeLedger,adjustLedgerSummary,ledgerView,boundedSummary} from '../lib/ledger-summary.ts';
const id=n=>String(n).padStart(36,'0'),people={[id(1)]:'Ada Example',[id(2)]:'Ben Example'};
const rows=Array.from({length:260},(_,i)=>{const day='2026-'+String(1+i%12).padStart(2,'0')+'-'+String(1+i%28).padStart(2,'0'),category=['Member subs','Wine bill','Other','Bank'][i%4],kind=i%13===0?'Opening balance':i%3===0?'Payment':'Expense',cents=(i%3===0?1:-1)*(i+5)*17;
 return {id:id(i+300),day,created:i,category,kind,cents:i%5===0?0:cents,voided:i%17===0,note:'Entry '+i,shares:category==='Member subs'||category==='Wine bill'?{[id(1)]:cents,[id(3)]:i+5}:{},names:{[id(1)]:'Ada Example',[id(3)]:'Former Example'}}});
const sorted=rows.slice().sort((a,b)=>b.day.localeCompare(a.day)||b.created-a.created);
function check(summary,source){
 for(const period of ['', '2026-01','2026-04','2026-12','2027-01']){
  const bank=ledgerView(summary,'bank',period,'',0,people);assert.deepEqual(bank.bankTotals,bankTotals(source,period));
  for(const [section,category] of [['subs','Member subs'],['wine','Wine bill']]){
   const view=ledgerView(summary,section,period,'',0,people),expected=balances(source.filter(row=>row.category===category&&row.day.startsWith(period)),people);
   assert.deepEqual(view.members,expected);assert.equal(view.total,source.filter(row=>row.category===category&&row.day.startsWith(period)).length);
   const visited=[];for(let page=0;page<Math.ceil(view.total/view.size);page++)visited.push(...ledgerView(summary,section,period,'',page,people).ids);
   assert.deepEqual(visited,source.filter(row=>row.category===category&&row.day.startsWith(period)).map(r=>r.id));
  }
 }
}
test('exact bank carry-forward, member balances, former players, voids and pages agree with original full-history calculations',()=>{const summary=summarizeLedger(sorted);assert(boundedSummary(summary));check(summary,sorted);const copy=JSON.parse(JSON.stringify(summary));check(copy,sorted)});
test('atomic additive and subtractive rollup preserves exact balances, search and deleting the last entry',()=>{const summary=summarizeLedger(sorted),removed=sorted.slice(0,28),left=sorted.slice(28);
 for(const row of removed)adjustLedgerSummary(summary,row,-1);check(summary,left);
 for(const row of removed)adjustLedgerSummary(summary,row,1);check(summary,sorted);
 const result=ledgerView(summary,'wine','','Entry 1',0,people);assert.deepEqual(result.ids,sorted.filter(row=>row.category==='Wine bill'&&[row.note,row.category,row.kind,...Object.values(row.names)].join(' ').toLowerCase().includes('entry 1')).slice(0,24).map(r=>r.id));
 for(const row of sorted)adjustLedgerSummary(summary,row,-1);check(summary,[]);
});

test('bank direction filters are applied before seven-entry pages without changing totals',()=>{
 const summary=summarizeLedger(sorted);
 for(const flow of ['all','in','out']){
  const expected=sorted.filter(r=>r.cents!==0&&(flow==='all'||!r.voided&&r.kind!=='Opening balance'&&(flow==='in'?r.cents>0:r.cents<0)));
  const result=ledgerView(summary,'bank','','',0,people,7,flow);assert.equal(result.total,expected.length);
  assert.deepEqual(result.bankTotals,bankTotals(sorted,''));
  const ids=[];for(let page=0;page<Math.ceil(result.total/7);page++)ids.push(...ledgerView(summary,'bank','','',page,people,7,flow).ids);
  assert.deepEqual(ids,expected.map(r=>r.id));assert(result.ids.length<=7);
 }
});
