import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
const hook=registerHooks({resolve(name,ctx,next){
 if(name==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>globalThis.financeServices;export const requireAdmin=async()=>{if(!globalThis.financeAdmin)throw Error("denied");return {uid:"admin"}}'};
 if(name==='@/lib/admin-security')return {shortCircuit:true,url:'data:text/javascript,import {createHash} from "node:crypto";export const sameOrigin=async()=>true;export const allowAttempt=async()=>true;export const digest=s=>createHash("sha256").update(s).digest("hex")'};
 if(name==='@/lib/ledger')return next(new URL('../lib/ledger.ts',import.meta.url).href,ctx);
 if(name==='@/lib/ledger-summary')return next(new URL('../lib/ledger-summary.ts',import.meta.url).href,ctx);
 if(name==='@/lib/finance-dashboard')return next(new URL('../lib/finance-dashboard.ts',import.meta.url).href,ctx);
 if(name==='@/lib/finance-description')return next(new URL('../lib/finance-description.ts',import.meta.url).href,ctx);
 return next(name,ctx)
}});
const {accountsData,financeDashboardData,financeQuickActionNames,postEntry,editEntry,deleteEntry}=await import('../app/admin/finance/actions.ts');
const {ledgerSummaryPath,decodeLedgerSummary,memberLedgerBalances}=await import('../lib/ledger-summary.ts');
hook.deregister();
const id=n=>String(n).padStart(36,'0');
const member=id(999),rows=new Map(),reads=[],writes=[];
for(let i=1;i<=60;i++)rows.set('clubLedger/'+id(i),{created:1700000000000+i,day:'2026-12-01',kind:'Subscription',note:'Subscription',category:'Member subs',cents:0,shares:{[member]:100},names:{[member]:'Test Member'}});
rows.set('players/'+member,{firstName:'Test',surname:'Member'});
const snap=(path)=>({id:path.split('/').at(-1),exists:rows.has(path),data:()=>structuredClone(rows.get(path)),get:k=>structuredClone(rows.get(path)?.[k])});
const ref=path=>({path});
const query=name=>({name,orderBy(){return this},select(){return this},count(){return {name,aggregate:true}},doc(id){return ref(name+'/'+id)},async get(){return read(this)}});
function read(q){if(q.path){reads.push(q.path);return snap(q.path)}const docs=[...rows.keys()].filter(p=>p.startsWith(q.name+'/')).map(snap);if(q.aggregate){reads.push('count:'+q.name);return {data:()=>({count:docs.length})}}reads.push('scan:'+q.name);return {docs}}
const tx={get:async q=>read(q),getAll:async(...refs)=>refs.map(read),set(r,v){writes.push(r.path);rows.set(r.path,structuredClone(v))},create(r,v){assert(!rows.has(r.path));this.set(r,v)},delete(r){writes.push(r.path);rows.delete(r.path)}};
globalThis.financeServices={db:{doc:ref,collection:query,runTransaction:async fn=>fn(tx)}};globalThis.financeAdmin=true;
test('quick entry reads only cached registered names and requires admin',async()=>{
 reads.length=0; writes.length=0; globalThis.financeAdmin=true;
 const names=await financeQuickActionNames();assert.equal(names[member],'Test Member');
 assert.deepEqual(reads,['scan:players']);assert.equal(writes.length,0);
 reads.length=0;assert.deepEqual(await financeQuickActionNames(),names);assert.equal(reads.length,0);
 globalThis.financeAdmin=false;await assert.rejects(financeQuickActionNames(),/denied/);assert.equal(reads.length,0);globalThis.financeAdmin=true;
});

test('ledger migration reconciles all rows, uses selected page reads, and atomically posts/deletes exact rollups',async()=>{
 const first=await accountsData('subs');assert.equal(first.rows.length,24);assert.equal(first.total,60);assert.equal(first.members[0].due,6000);assert.equal(writes.length,1);assert.equal(writes[0],ledgerSummaryPath);
 reads.length=0;const second=await accountsData('subs','','',1);assert.equal(second.rows.length,24);assert.equal(second.members[0].due,6000);assert.equal(reads.filter(s=>s.startsWith('clubLedger/')).length,24);assert(!reads.includes('scan:clubLedger'));
 const draft={id:id(888),kind:'Payment',category:'Member subs',note:'',day:'2026-12-02',amount:'10',players:[member],paidByClub:false};
 const payment=await postEntry(draft);assert(payment);assert.equal(memberLedgerBalances(decodeLedgerSummary(rows.get(ledgerSummaryPath)),member)[0],5000);const n=writes.length;assert(await postEntry(draft));assert.equal(writes.length,n);
 const bank=await accountsData('bank');assert.equal(bank.bankTotals[1],1000);assert.equal(bank.rows.length,1);
 assert(await deleteEntry(payment.id,payment.created));assert.equal((await accountsData('subs')).members[0].due,6000);
 rows.delete('clubLedger/'+id(1));reads.length=0;assert.equal((await accountsData('subs')).members[0].due,5900);assert(reads.includes('scan:clubLedger'));
 globalThis.financeAdmin=false;await assert.rejects(accountsData('subs'),/denied/);
});

test('finance overview uses the same warm summary and bounds bank document reads to three, without player scan or writes',async()=>{
 globalThis.financeAdmin=true;
 for(let i=0;i<9;i++){
   const draft={id:id(2000+i),kind:'Payment',category:'Other',note:'Synthetic bank entry '+i,day:'2026-12-03',amount:'10',players:[],paidByClub:false};
   assert(await postEntry(draft));
 }
 reads.length=0;writes.length=0;
 const overview=await financeDashboardData();
 assert.equal(overview.rows.length,3);assert.equal(overview.balance,9000);assert.equal(overview.income,9000);
 assert.equal(overview.outstanding,5900);assert.deepEqual(overview.members,{paid:0,outstanding:1,assessed:1});
 assert.equal(reads.filter(s=>s.startsWith('clubLedger/')).length,3);
 assert.equal(reads.filter(s=>s===ledgerSummaryPath).length,1);assert.equal(reads.filter(s=>s==='count:clubLedger').length,1);
 assert(!reads.includes('scan:clubLedger'));assert(!reads.includes('scan:players'));assert.equal(writes.length,0);
 reads.length=0;
 const previous=await financeDashboardData('2026-11');
 assert.equal(previous.rows.length,0);assert.equal(previous.balance,0);
 assert.equal(previous.outstanding,0);assert.equal(previous.cashFlow.at(-1).month,'2026-11');
 assert.deepEqual(reads,[ledgerSummaryPath,'count:clubLedger']);
 await assert.rejects(financeDashboardData('2026-13'),/Invalid/);
 globalThis.financeAdmin=false;reads.length=0;await assert.rejects(financeDashboardData(),/denied/);assert.equal(reads.length,0);
});
test('dashboard preference and explicit authenticated override remain while switch controls are removed',()=>{
 const dashboard=readFileSync('app/admin/dashboard.tsx','utf8'),page=readFileSync('app/admin/(overview)/page.tsx','utf8');
 assert.doesNotMatch(dashboard,/switchDashboard|Switch dashboard|dashboard-switch/);
 assert.ok(page.includes('resolveAdminDashboard(user.dashboardMode,dashboard)'));
 assert.ok(dashboard.includes('className="calendar"'));
});

test('new wine splits retain supplier cents and chosen mode through the actual ledger actions and history decoder',async()=>{
 globalThis.financeAdmin=true;
 const others=[id(997),id(998)],players=[member,...others];
 for(const [i,p] of others.entries())rows.set('players/'+p,{firstName:'Synthetic',surname:'Member '+i});
 const base={id:id(3001),kind:'Wine split',category:'Wine bill',note:'',day:'2026-12-04',amount:'222.90',players,paidByClub:true};
 reads.length=0;writes.length=0;
 assert.equal(await postEntry(base),false);assert.equal(writes.length,0);
 const previous=await postEntry({...base,wineRounding:'previous'});
 assert.equal(previous.wineBillCents,22290);assert.equal(previous.wineRounding,'previous');assert.equal(previous.cents,-22290);
 assert.deepEqual(Object.values(previous.shares),[7000,7000,7000]);
 assert.deepEqual(writes.sort(),['clubLedger/'+base.id,ledgerSummaryPath].sort());
 const persisted=rows.get('clubLedger/'+base.id);assert.equal(persisted.wineBillCents,22290);assert.equal(persisted.wineRounding,'previous');
 const retries=writes.length;assert(await postEntry({...base,wineRounding:'previous'}));assert.equal(writes.length,retries);
 assert.equal(await postEntry({...base,wineRounding:'next'}),false);assert.equal(writes.length,retries);
 const next=await postEntry({...base,id:id(3002),paidByClub:false,wineRounding:'next'});
 assert.equal(next.cents,0);assert.equal(next.wineBillCents,22290);assert.equal(next.wineRounding,'next');assert.deepEqual(Object.values(next.shares),[8000,8000,8000]);
 const history=await accountsData('wine');
 assert.deepEqual(history.rows.map(r=>[r.wineBillCents,r.wineRounding,r.cents]).sort((a,b)=>String(a[1]).localeCompare(String(b[1]))),[[22290,'next',0],[22290,'previous',-22290]]);
 const bank=await accountsData('bank');assert.equal(bank.bankTotals[2],22290);
 assert.equal(bank.rows.find(r=>r.id===previous.id).wineBillCents,22290);assert.equal(bank.rows.find(r=>r.id===previous.id).wineRounding,'previous');
 assert.equal(history.members.find(p=>p.id===member).due,15000);
 assert(await deleteEntry(previous.id,previous.created));assert.equal((await accountsData('bank')).bankTotals[2],0);
 assert.equal((await accountsData('wine')).members.find(p=>p.id===member).due,8000);
 assert(await deleteEntry(next.id,next.created));assert.equal((await accountsData('wine')).members.find(p=>p.id===member).due,0);
 const customDraft={...base,id:id(3003),wineRounding:'custom',wineCustomTotal:'230.00'};
 writes.length=0;
 const custom=await postEntry(customDraft);
 assert.equal(custom.cents,-22290);assert.equal(custom.wineBillCents,22290);assert.equal(custom.wineRounding,'custom');
 assert.equal(Object.values(custom.shares).reduce((a,b)=>a+b,0),23000);
 assert.deepEqual(writes.sort(),['clubLedger/'+custom.id,ledgerSummaryPath].sort());
 const count=writes.length;assert(await postEntry({...customDraft,players:[...players].reverse()}));assert.equal(writes.length,count);
 assert.equal(await postEntry({...customDraft,wineCustomTotal:'230.01'}),false);
 assert.equal(writes.length,count);
 const stored=(await accountsData('wine')).rows.find(r=>r.id===custom.id);
 assert.equal(stored.wineRounding,'custom');assert.equal(stored.wineBillCents,22290);assert.deepEqual(stored.shares,custom.shares);
 assert.equal((await accountsData('bank')).bankTotals[2],22290);
 assert(await deleteEntry(custom.id,custom.created));assert.equal((await accountsData('bank')).bankTotals[2],0);
 const original=await postEntry({...base,id:id(3004),amount:'222.91',wineRounding:'original'});
 assert.equal(original.cents,-22291);assert.equal(original.wineRounding,'original');
 assert.equal(Object.values(original.shares).reduce((a,b)=>a+b,0),22291);
 assert.equal((await accountsData('wine')).rows.find(r=>r.id===original.id).wineRounding,'original');
 assert(await deleteEntry(original.id,original.created));assert.equal((await accountsData('bank')).bankTotals[2],0);
 const perMemberDraft={...base,id:id(3005),wineRounding:'custom-per-member',wineCustomPerMember:'50'};
 writes.length=0;
 const perMember=await postEntry(perMemberDraft);
 assert.equal(perMember.cents,-22290);assert.equal(perMember.wineBillCents,22290);
 assert.deepEqual(Object.values(perMember.shares),[5000,5000,5000]);
 assert.deepEqual(writes.sort(),['clubLedger/'+perMember.id,ledgerSummaryPath].sort());
 const persistedPerMember=(await accountsData('wine')).rows.find(r=>r.id===perMember.id);
 assert.equal(persistedPerMember.wineRounding,'custom-per-member');assert.deepEqual(persistedPerMember.shares,perMember.shares);
 assert(await postEntry({...perMemberDraft,players:[...players].reverse()}));
 assert.equal(await postEntry({...perMemberDraft,wineCustomPerMember:'60'}),false);
 assert(await deleteEntry(perMember.id,perMember.created));assert.equal((await accountsData('bank')).bankTotals[2],0);
});

test('new finance descriptions capitalize conservatively and old signed retries never rewrite history',async()=>{
 globalThis.financeAdmin=true;
 const draft={id:id(3000),kind:'Payment',category:'Other',note:'club supplies. paid by eWallet ref-123',day:'2026-12-03',amount:'10',players:[],paidByClub:false};
 const entry=await postEntry(draft);assert.equal(entry.note,'Club supplies. Paid by eWallet ref-123');
 const before=writes.length;assert.equal((await postEntry({...draft,note:'Club supplies. Paid by eWallet ref-123'})).note,entry.note);assert.equal(writes.length,before);
 const old={...draft,id:id(3001),note:'board repair. paid cash'};
 const oldEntry={id:old.id,created:100,day:old.day,kind:old.kind,category:old.category,note:old.note,cents:1000,shares:{},names:{},voided:false};
 const oldSignature=createHash('sha256').update(JSON.stringify([old.day,old.kind,old.category,old.note,{shares:{},cents:1000}])).digest('hex');
 rows.set('clubLedger/'+old.id,{...oldEntry,by:'admin',signature:oldSignature});
 const saved=structuredClone(rows.get('clubLedger/'+old.id)),beforeRetry=writes.length;
 assert.equal((await postEntry({...old,note:'Board repair. Paid cash'})).note,old.note);
 assert.equal(await postEntry({...old,note:'Board repair. Unpaid cash'}),false);
 assert.equal(await postEntry({...old,note:'Board repair. Paid cash',amount:'11'}),false);
 assert.deepEqual(rows.get('clubLedger/'+old.id),saved);assert.equal(writes.length,beforeRetry);
 globalThis.financeAdmin=false;
});
test('edit ordinary entries atomically rebalances months and members, retains audit history and rejects stale edits or deletes',async()=>{
 globalThis.financeAdmin=true;
 const draft={id:id(4100),kind:'Payment',category:'Member subs',note:'',day:'2026-12-10',amount:'10',players:[member],paidByClub:false};
 const before=(await accountsData('subs')).members.find(p=>p.id===member).due;
 const row=await postEntry(draft);assert.ok(row);
 const priorBank=(await accountsData('bank')).bankTotals[1];
 const changed={...draft,amount:'25.50',day:'2026-11-10'};
 reads.length=0;writes.length=0;
 const edited=await editEntry(changed,row.created,0);
 assert.equal(edited.id,row.id);assert.equal(edited.created,row.created);assert.equal(edited.revision,1);assert.equal(edited.cents,2550);assert.equal(edited.shares[member],-2550);
 assert.deepEqual(writes.sort(),['clubLedger/'+row.id,ledgerSummaryPath].sort());
 assert.deepEqual(reads.sort(),['clubLedger/'+row.id,ledgerSummaryPath].sort());
 assert.equal(rows.get('clubLedger/'+row.id).editHistory[0].cents,1000);
 assert.equal(rows.get('clubLedger/'+row.id).editHistory[0].day,'2026-12-10');
 assert.equal((await accountsData('subs')).members.find(p=>p.id===member).due,before-2550);
 assert.equal((await accountsData('bank')).bankTotals[1],priorBank+1550);
 const saved=(await accountsData('bank','2026-11')).rows.find(r=>r.id===row.id);assert.equal(saved.revision,1);
 const n=writes.length;assert.deepEqual(await editEntry(changed,row.created,0),edited);assert.equal(writes.length,n);
 assert.equal(await editEntry({...changed,amount:'26'},row.created,0),false);assert.equal(await deleteEntry(row.id,row.created,0),false);
 assert.equal(await editEntry({...changed,kind:'Expense'},row.created,1),false);
 assert.equal(await editEntry({...changed,category:'Wine bill'},row.created,1),false);
 assert.equal(writes.length,n);
 assert(await deleteEntry(row.id,row.created,1));assert.equal((await accountsData('subs')).members.find(p=>p.id===member).due,before);
 const wine=await postEntry({...draft,id:id(4101),kind:'Wine split',category:'Wine bill',wineRounding:'original'});
 assert.equal(await editEntry({...draft,id:wine.id,amount:'30'},wine.created,0),false);
 assert(await deleteEntry(wine.id,wine.created));
 globalThis.financeAdmin=false;await assert.rejects(editEntry(changed,row.created,1),/denied/);globalThis.financeAdmin=true;
});
test('additional charges preserve fixed subs, exact member debt, labels, bank and atomic edits/deletion',async()=>{
 globalThis.financeAdmin=true;
 const before=await accountsData('subs'),beforeBank=(await accountsData('bank')).bankTotals;
 const previous=before.members.find(p=>p.id===member);
 const input={id:id(5100),kind:'Additional charge',category:'Member subs',note:'khokis. oche fee',day:'2026-12-15',amount:'12.35',players:[member],paidByClub:true};
 writes.length=0;
 assert.equal(await postEntry({...input,note:' '}),false);
 assert.equal(writes.length,0);
 const row=await postEntry(input);assert.ok(row);assert.equal(row.note,'Khokis. Oche fee');assert.equal(row.cents,0);assert.equal(row.shares[member],1235);
 assert.deepEqual(writes.sort(),['clubLedger/'+row.id,ledgerSummaryPath].sort());
 const view=await accountsData('subs'),p=view.members.find(v=>v.id===member);
 assert.equal(p.charged,previous.charged+1235);assert.equal(p.additionalCharged,1235);assert.equal(p.charged-p.additionalCharged,previous.charged);
 assert.equal(p.due,previous.due+1235);assert.deepEqual((await accountsData('bank')).bankTotals,beforeBank);
 assert.equal((await accountsData('subs','','khokis')).rows[0].note,row.note);
 const updated=await editEntry({...input,note:'replacement khokis',amount:'18.90'},row.created,0);
 assert.equal(updated.note,'Replacement khokis');assert.equal(updated.cents,0);assert.equal(updated.shares[member],1890);
 assert.equal((await accountsData('subs')).members.find(v=>v.id===member).additionalCharged,1890);
 assert.equal(await deleteEntry(row.id,row.created,0),false);
 assert(await deleteEntry(row.id,row.created,1));
 assert.deepEqual((await accountsData('subs')).members.find(v=>v.id===member),previous);
 assert.deepEqual((await accountsData('bank')).bankTotals,beforeBank);
});

test('opening balance remains an editable historical entry without an extra off-page read',async()=>{
 globalThis.financeAdmin=true;
 const draft={id:id(9100),kind:'Opening balance',category:'Bank',note:'',day:'2026-01-01',amount:'125.50',players:[],paidByClub:false,credit:false};
 const opening=await postEntry(draft);assert.ok(opening);
 reads.length=0;writes.length=0;
 const payments=await accountsData('bank','','Synthetic bank entry');
 assert.ok(payments.rows.length>0);
 assert.equal(reads.filter(x=>x.startsWith('clubLedger/')).length,payments.rows.length);
 assert.ok(!reads.includes('clubLedger/'+opening.id));assert.equal(writes.length,0);
 const original=await accountsData('bank','','opening balance');
 assert.ok(original.rows.some(r=>r.id===opening.id&&r.kind==='Opening balance'&&r.cents===12550));
 const corrected=await editEntry({...draft,id:opening.id,amount:'125.75'},opening.created,0);assert.ok(corrected);assert.equal(corrected.cents,12575);
 assert.equal((await accountsData('bank','','opening balance')).rows.find(r=>r.id===opening.id).cents,12575);
});

test('bank transaction page and flow filters read at most seven indexed records and preserve balances',async()=>{
 globalThis.financeAdmin=true;
 const all=await accountsData('bank');assert.equal(all.size,7);
 for(const flow of ['in','out']){
  reads.length=0;writes.length=0;
  const data=await accountsData('bank','','',0,flow);
  assert.equal(data.flow,flow);assert.equal(data.size,7);assert.deepEqual(data.bankTotals,all.bankTotals);
  assert(data.rows.every(r=>!r.voided&&r.kind!=='Opening balance'&&(flow==='in'?r.cents>0:r.cents<0)));
  assert(reads.filter(s=>s.startsWith('clubLedger/')).length<=7);assert(!reads.includes('scan:clubLedger'));assert.equal(writes.length,0);
 }
 await assert.rejects(accountsData('bank','','',0,'invalid'),/Invalid/);
});
