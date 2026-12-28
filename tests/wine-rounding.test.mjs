import test from 'node:test';
import assert from 'node:assert/strict';
import {allocation,amountCents,roundWineShare,wineRoundingOptions,wineCustomOption,wineCustomPerMemberOption,wineEntryAmounts,bankTotals,balances,statement} from '../lib/ledger.ts';
import {emptySummary,adjustLedgerSummary,ledgerView} from '../lib/ledger-summary.ts';
const players=['a','b','c'].map(x=>x.repeat(36)),names=Object.fromEntries(players.map((id,i)=>[id,'Member '+(i+1)]));
const draft={id:'x',kind:'Wine split',category:'Wine bill',day:'2026-12-01',note:'',amount:'222.90',players,paidByClub:true};
const option=(amount,count,mode)=>wineRoundingOptions(amount,count).choices.find(c=>c.mode===mode);
test('previous or next R10 derives from exact rational share, including no cents or single rand',()=>{
 assert.equal(amountCents('74.30'),7430);
 assert.equal(amountCents('80'),8000);
 assert.equal(roundWineShare(7430,1,'previous'),7000);
 assert.equal(roundWineShare(7430,1,'next'),8000);
 assert.equal(roundWineShare(8000,1,'previous'),8000);
 assert.equal(roundWineShare(8000,1,'next'),8000);
 assert.deepEqual(option('222.90',3,'previous'),{mode:'previous',perPerson:7000,charged:21000,difference:-1290,enabled:true});
 assert.deepEqual(option('222.90',3,'next'),{mode:'next',perPerson:8000,charged:24000,difference:1710,enabled:true});
 assert.equal(wineRoundingOptions('240.00',3).exact,true);
 assert.equal(option('20.01',2,'previous').perPerson,1000);
 assert.equal(option('20.01',2,'next').perPerson,2000);
 assert.equal(option('20.00',2,'next').perPerson,1000);
 // Independent nonuniform shares, not a new weighted split UI.
 assert.deepEqual([7430,8000,8001].map(c=>roundWineShare(c,1,'next')),[8000,8000,9000]);
 assert.deepEqual([7430,8000,8001].map(c=>roundWineShare(c,1,'previous')),[7000,8000,8000]);
});
test('explicit mode required, exact mode equality, disabled-zero choice and number bounds',()=>{
 assert.equal(allocation(draft),null);
 assert.equal(allocation({...draft,wineRounding:'tampered'}),null);
 assert.equal(allocation({...draft,wineRounding:'previous',amount:'9.00'}),null);
 assert.equal(option('9.00',3,'previous').enabled,false);
 assert.equal(option('9.00',3,'next').enabled,true);
 assert.deepEqual(Object.values(allocation({...draft,wineRounding:'next',amount:'9.00'}).shares),[1000,1000,1000]);
 assert.equal(wineRoundingOptions('0',3),null);
 assert.equal(wineRoundingOptions('0.01',3),null);
 assert.equal(wineRoundingOptions('12.345',3),null);
 assert.equal(wineRoundingOptions('10000000',1),null);
 assert.equal(wineRoundingOptions('800',201),null);
 assert.equal(roundWineShare(Number.MAX_SAFE_INTEGER,1,'next'),null);
 assert.equal(roundWineShare(-1,1,'next'),null);
 assert.equal(roundWineShare(1000,0,'next'),null);
 assert.equal(roundWineShare(1000,1.5,'next'),null);
 assert.equal(option('9999999.99',200,'next').charged,1000000000);
 assert.deepEqual(allocation({...draft,amount:'240',wineRounding:'previous'}).shares,allocation({...draft,amount:'240',wineRounding:'next'}).shares);
});
test('server allocation recomputes amounts and preserves supplier expense, rounded charges and chosen mode',()=>{
 for(const [mode,each] of [['previous',7000],['next',8000]]){
  const a=allocation({...draft,wineRounding:mode,wineBillCents:1,shares:{[players[0]]:1},cents:1});
  assert.deepEqual(a,{shares:Object.fromEntries(players.map(p=>[p,each])),cents:-22290,wineBillCents:22290,wineRounding:mode});
  const other=allocation({...draft,wineRounding:mode,paidByClub:false});
  assert.equal(other.cents,0);assert.equal(other.wineBillCents,22290);
  const row={...draft,...a,names,created:1,voided:false};
  assert.deepEqual(bankTotals([row],''),[0,0,22290,-22290]);
  assert.deepEqual(balances([row],names).map(p=>p.charged),[each,each,each]);
  assert.equal(statement([row],players[0],'Wine bill','').closing,each);
  assert.equal(wineEntryAmounts(row).difference,each*3-22290);
  const summary=adjustLedgerSummary(emptySummary(),row,1);
  assert.deepEqual(ledgerView(summary,'bank','','',0,names).bankTotals,[0,0,22290,-22290]);
  assert.deepEqual(ledgerView(summary,'wine','','',0,names).members.map(p=>p.charged),[each,each,each]);
  adjustLedgerSummary(summary,row,-1);
  assert.deepEqual(ledgerView(summary,'bank','','',0,names).bankTotals,[0,0,0,0]);
  assert.deepEqual(ledgerView(summary,'wine','','',0,names).members.map(p=>p.charged),[0,0,0]);
 }
});
test('manual amounts and historic exact splits retain unchanged stored accounting',()=>{
 for(const kind of ['Payment','Subscription','Expense','Opening balance']){
   const category=kind==='Expense'?'Other':'Member subs',d={...draft,category,kind,players:kind==='Expense'?[]:[players[0]],amount:'74.30',credit:false,note:'Manual',wineRounding:'next'};
   const a=allocation(d);
   assert.equal(a.wineBillCents,undefined);assert.equal(a.wineRounding,undefined);
   assert.equal(kind==='Payment'?a.cents:kind==='Expense'?-a.cents:a.shares[players[0]],7430);
 }
 const legacy={...draft,shares:{[players[0]]:7430,[players[1]]:7430,[players[2]]:7430},cents:-22290};
 assert.deepEqual(wineEntryAmounts(legacy),{supplierCents:22290,charged:22290,difference:0,mode:undefined});
 assert.deepEqual(wineEntryAmounts({...legacy,cents:0}),{supplierCents:22290,charged:22290,difference:0,mode:undefined});
});
test('custom collection total is exact and deterministically divided without changing supplier expense',()=>{
 const custom={...draft,wineRounding:'custom',wineCustomTotal:'230.00'};
 assert.deepEqual(wineCustomOption('222.90',3,'230.00'),{perPerson:7666,remainder:2,charged:23000,difference:710});
 const a=allocation(custom);
 assert.deepEqual(a,{shares:{[players[0]]:7667,[players[1]]:7667,[players[2]]:7666},cents:-22290,wineBillCents:22290,wineRounding:'custom'});
 assert.deepEqual(allocation({...custom,players:[...players].reverse()}),a);
 assert.equal(allocation({...custom,paidByClub:false}).cents,0);
 assert.equal(wineEntryAmounts({...custom,...a}).difference,710);
 assert.equal(wineCustomOption('222.90',3,'210').difference,-1290);
 assert.equal(wineCustomOption('222.90',3,'222.90').difference,0);
 for(const value of [undefined,'','0','0.02','-2','1.001','10000000','Infinity',230])assert.equal(allocation({...custom,wineCustomTotal:value}),null);
 assert.equal(allocation({...custom,wineRounding:undefined}),null);
 assert.equal(allocation({...custom,wineRounding:'previous'}).shares[players[0]],7000);
 assert.equal(roundWineShare(22290,3,'custom'),null);
});
test('default original split preserves exact cents; changing or removing an alternative restores it',()=>{
 const original=allocation({...draft,wineRounding:'original',amount:'222.91',wineCustomTotal:'999'});
 assert.equal(original.cents,-22291);assert.equal(original.wineRounding,'original');
 assert.deepEqual(Object.values(original.shares),[7431,7430,7430]);
 assert.equal(wineEntryAmounts({...draft,...original}).difference,0);
 assert.deepEqual(allocation({...draft,amount:'222.91',players:[...players].reverse(),wineRounding:'original'}),original);
});
test('R580 divided across 15 members: R50 custom EACH collects R750 with R170 club surplus',()=>{
 const fifteen=Array.from({length:15},(_,i)=>i.toString(16).padStart(36,'0'));
 const bill={...draft,amount:'580',players:fifteen};
 assert.deepEqual(wineCustomPerMemberOption('580',15,'50'),{perPerson:5000,charged:75000,difference:17000});
 assert.deepEqual(wineCustomPerMemberOption('580',15,'30'),{perPerson:3000,charged:45000,difference:-13000});
 assert.equal(wineCustomPerMemberOption('580',15,'40').difference,2000);
 const original=allocation({...bill,wineRounding:'original'});
 assert.equal(Object.values(original.shares).reduce((a,b)=>a+b,0),58000);
 assert.equal(Object.values(original.shares).filter(c=>c===3867).length,10);
 const mode={...bill,wineRounding:'custom-per-member',wineCustomPerMember:'50'};
 const a=allocation(mode);
 assert.deepEqual(Object.values(a.shares),Array(15).fill(5000));
 assert.equal(a.cents,-58000);assert.equal(a.wineBillCents,58000);
 assert.equal(wineEntryAmounts({...mode,...a}).difference,17000);
 assert.deepEqual(allocation({...mode,players:[...fifteen].reverse()}),a);
 assert.equal(allocation({...mode,paidByClub:false}).cents,0);
 for(const value of [undefined,'','0','-2','1.001','10000000','9999999','Infinity',50])assert.equal(allocation({...mode,wineCustomPerMember:value}),null);
 // Old combined-total mode remains distinct so a stale form never silently changes charges.
 assert.equal(wineEntryAmounts({...bill,...allocation({...bill,wineRounding:'custom',wineCustomTotal:'50'})}).difference,-53000);
});