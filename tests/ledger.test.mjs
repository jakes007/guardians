import test from 'node:test';
import assert from 'node:assert/strict';
import {allocation,bankTotals,balances,statement} from '../lib/ledger.ts';
const players=['a','b','c'].map(x=>x.repeat(36));
const draft={players,amount:'100.00',day:'2026-12-01',category:'Wine bill',kind:'Wine split',note:'Practice',paidByClub:false,wineRounding:'next'};
test('wine split rounds member charges while only the original club spending affects the bank',()=>{
  const split=allocation(draft);
  assert.deepEqual(Object.values(split.shares),[4000,4000,4000]);
  assert.equal(split.cents,0);
  assert.equal(allocation({...draft,paidByClub:true}).cents,-10000);
  assert.equal(allocation({...draft,players:[players[0],players[0]]}),null);
  assert.equal(allocation({...draft,amount:'0.01'}),null);
});
test('subscription charges are per member and payments and voids reconcile',()=>{
  const subs={...draft,category:'Member subs',kind:'Subscription'};
  const charge=allocation(subs);
  assert.equal(charge.cents,0);
  const payment=allocation({...subs,kind:'Payment',players:[players[0]],amount:'32.15'});
  assert.equal(payment.cents,3215);
  const rows=balances([charge,payment,{...payment,voided:true}],Object.fromEntries(players.map(id=>[id,id])));
  assert.deepEqual(rows.map(p=>p.due),[10000,10000,6785]);
  assert.equal(allocation({...subs,kind:'Payment'}),null);
  assert.equal(allocation({...subs,amount:'12.345'}),null);
  assert.equal(allocation({...subs,day:'2026-02-30'}),null);
});

test('member entries do not require notes but Other does',()=>{
  for(const category of ['Member subs','Wine bill','Other']){
    const d={...draft,kind:'Payment',category,note:'',players:category==='Other'?[]:[players[0]]};
    assert.equal(!!allocation(d),category!=='Other');
  }
  assert(allocation({...draft,note:''}));
});

test('statement carries opening amounts and separates payments, credits and categories',()=>{
 const rows=[['2026-12-03',-600],['2026-11-05',300],['2026-12-01',200],['2027-01-01',800],['2026-12-02',400,'Member subs'],['2026-12-05',750,'Wine bill',true]].map(([day,value,category='Wine bill',voided])=>({day,shares:{a:value,b:900},category,voided}));
 const r=statement(rows,'a','Wine bill','2026-12');
 assert.deepEqual([r.opening,r.charges,r.payments,r.closing],[300,200,600,-100]);
 assert.deepEqual(r.items.map(i=>i.balance),[500,-100]);
 assert.equal(statement(rows,'a','','2026-12').closing,300);
});

test('opening debt and credit carry forward once without moving bank funds',()=>{
  const [id]=players;
  const start={...draft,players:[id],kind:'Opening balance',credit:false};
  assert.equal(allocation({...start,players}),null);
  assert.equal(allocation({...start,category:'Other'}),null);
  const row={...start,...allocation(start)};
  assert.equal(row.cents,0);
  assert.equal(allocation({...start,credit:true}).shares[id],-10000);
  const payment={...start,kind:'Payment',amount:'30.00',day:'2026-12-10'};
  const rows=[{...payment,...allocation(payment)},row];
  assert.equal(balances(rows,{[id]:'Member'})[0].due,7000);
  const report=statement(rows,id,'','');
  assert.deepEqual([report.opening,report.charges,report.payments,report.closing],[10000,0,3000,7000]);
  assert.equal(statement(rows,id,'','2026-11').opening,0);
  assert.equal(statement(rows,id,'','2027-01').opening,7000);
});

test('a named Other payment is attributed without reducing member debt',()=>{
 const other={...draft,category:'Other',kind:'Payment',players:[players[0]],note:'Club shirts'};
 assert.deepEqual(allocation(other),{shares:{},cents:10000});
 assert.equal(allocation({...other,players}),null);
});

test('club opening balance is separate from members and cash flow',()=>{
  const bank={...draft,players:[],category:'Bank',kind:'Opening balance',credit:false,note:''};
  assert.deepEqual(allocation(bank),{shares:{},cents:10000});
  assert.deepEqual(allocation({...bank,credit:true}),{shares:{},cents:-10000});
  assert.equal(allocation({...bank,players}),null);
  assert.equal(allocation({...bank,kind:'Payment'}),null);
  const rows=[{...bank,...allocation(bank)},{day:'2026-12-02',cents:1500},{day:'2027-01-01',cents:-300},{day:'2027-01-02',cents:800,voided:true}];
  assert.deepEqual(bankTotals(rows,''),[10000,1500,300,11200]);
  assert.deepEqual(bankTotals(rows,'2026-11'),[0,0,0,0]);
  assert.deepEqual(bankTotals(rows,'2026-12'),[10000,1500,0,11500]);
  assert.deepEqual(bankTotals(rows,'2027-01'),[11500,0,300,11200]);
});

test('only faithful ordinary ledger transactions can be prefilled for editing',async()=>{
 const {editableLedgerDraft,allocation}=await import('../lib/ledger.ts');
 const id='a'.repeat(36),row={id,created:1,day:'2026-12-01',kind:'Payment',category:'Member subs',note:'Payment',cents:7400,shares:{[id]:-7400},names:{[id]:'Fictional'},voided:false};
 const draft=editableLedgerDraft(row);assert.equal(draft.amount,'74.00');assert.deepEqual(allocation(draft),{cents:7400,shares:row.shares});
 assert.equal(editableLedgerDraft({...row,kind:'Wine split'}),null);
 assert.equal(editableLedgerDraft({...row,voided:true}),null);
 const opening=editableLedgerDraft({...row,kind:'Opening balance',cents:0,shares:{[id]:-7400}});assert.equal(opening.credit,true);assert.equal(opening.amount,'74.00');
});
test('additional charges require exact positive per-member amounts, selected members and a description',async()=>{
 const {editableLedgerDraft}=await import('../lib/ledger.ts');
 const d={...draft,id:players[0],kind:'Additional charge',category:'Member subs',note:'Oche fee',amount:'1.23'};
 const a=allocation(d);assert.deepEqual(Object.values(a.shares),[123,123,123]);assert.equal(a.cents,0);
 for(const patch of [{note:' '},{players:[]},{category:'Wine bill'},{amount:'0'},{amount:'1.234'},{amount:'9999999.99'}])assert.equal(allocation({...d,...patch}),null);
 assert.deepEqual(allocation({...d,players:[...players].reverse()}),a);
 assert.equal(editableLedgerDraft({...d,...a,names:{},created:1,voided:false}).note,d.note);
 const result=statement([{...d,...a}],players[0],'Member subs','');assert.equal(result.closing,123);assert.equal(result.items[0].entry.note,'Oche fee');
});
