import test from 'node:test';
import assert from 'node:assert/strict';
import {allocation,balances} from '../lib/ledger.ts';
const players=['a','b','c'].map(x=>x.repeat(36));
const draft={players,amount:'100.00',day:'2026-12-01',category:'Wine bill',kind:'Wine split',note:'Practice',paidByClub:false};
test('wine split totals exactly to cents and only club spending affects the bank',()=>{
  const split=allocation(draft);
  assert.deepEqual(Object.values(split.shares),[3334,3333,3333]);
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
