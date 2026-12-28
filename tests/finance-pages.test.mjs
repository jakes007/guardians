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
 return next(name,ctx)
}});
const {accountsData,financeDashboardData,postEntry,deleteEntry}=await import('../app/admin/finance/actions.ts');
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

test('finance overview uses the same warm summary and bounds bank document reads to six, without player scan or writes',async()=>{
 globalThis.financeAdmin=true;
 for(let i=0;i<9;i++){
   const draft={id:id(2000+i),kind:'Payment',category:'Other',note:'Synthetic bank entry '+i,day:'2026-12-03',amount:'10',players:[],paidByClub:false};
   assert(await postEntry(draft));
 }
 reads.length=0;writes.length=0;
 const overview=await financeDashboardData();
 assert.equal(overview.rows.length,6);assert.equal(overview.balance,9000);assert.equal(overview.income,9000);
 assert.equal(overview.outstanding,5900);assert.deepEqual(overview.members,{paid:0,outstanding:1,assessed:1});
 assert.equal(reads.filter(s=>s.startsWith('clubLedger/')).length,6);
 assert.equal(reads.filter(s=>s===ledgerSummaryPath).length,1);assert.equal(reads.filter(s=>s==='count:clubLedger').length,1);
 assert(!reads.includes('scan:clubLedger'));assert(!reads.includes('scan:players'));assert.equal(writes.length,0);
 globalThis.financeAdmin=false;reads.length=0;await assert.rejects(financeDashboardData(),/denied/);assert.equal(reads.length,0);
});