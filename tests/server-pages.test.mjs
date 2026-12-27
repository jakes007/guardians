import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(name,ctx,next){
 if(name==='server-only')return {shortCircuit:true,url:'data:text/javascript,export{}'};
 if(name==='@/lib/guardians'||name==='./guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>globalThis.pageServices;export const requireAdmin=async()=>{if(!globalThis.pageAdmin)throw Error("denied");return {uid:"admin"}}'};
 if(['./player-login','./member-session-policy','./event-guests','./fixtures','./cost-trace'].includes(name))return next(name+'.ts',ctx);
 return next(name,ctx)
}});
const {listPlayersPage}=await import('../lib/players.ts');
const {readGuestPage}=await import('../lib/guest-registry.ts');
const {fixturePage}=await import('../app/admin/fixtures/list-data.ts');
hook.deregister();
const id=n=>String(n).padStart(36,'0');
const data=Array.from({length:601},(_,n)=>({id:id(n),firstName:'Test',surname:'Surname '+String(n).padStart(3,'0'),email:'test'+n+'@example.test',cellphone:'000',authUid:n%2?'private-'+n:null,lastLoginAt:Date.now()}));
const guests=data.map((p,i)=>({id:'guest-'+String(i).padStart(8,'0')+'-1111-4111-8111-'+String(i).padStart(12,'0'),name:'Guest '+String(i).padStart(3,'0')}));
const events=data.map((p,i)=>({id:String(i).padStart(64,'0'),name:'Event '+i,start:'2026-12-'+String(1+Math.floor(i/24)).padStart(2,'0')+'T19:00',status:i%2?'Live':'Draft',participantType:'Singles',format:'Round robin'})).reverse();
const reads=[];
function qry(name,rows){let start=0,count=Infinity;return {orderBy(){return this},select(){return this},limit(v){count=v;return this},startAfter(_value,key){start=rows.findIndex(r=>r.id===key)+1;return this},count(){return {get:async()=>({data:()=>({count:rows.length})})}},where(field,op,value){if(name==='players')return qry(name,rows.filter(r=>r.authUid));return qry(name,[])},async get(){const page=rows.slice(start,start+count);reads.push([name,page.length]);return {docs:page.map(r=>({id:r.id,get:k=>r[k],data:()=>r}))}}}}
globalThis.pageServices={db:{collection:name=>qry(name,name==='players'?data:name==='guestPlayers'?guests:name==='events'?events:[])},auth:{getUsers:async()=>({users:[]})}};globalThis.pageAdmin=true;
test('player browsing reads at most 25 registry records, searches beyond 500 and never sends auth UID',async()=>{const first=await listPlayersPage();assert.equal(first.players.length,24);assert.equal(first.total,601);assert.equal(first.linked,300);assert.deepEqual(reads.filter(([name])=>name==='players'),[['players',25]]);
 const second=await listPlayersPage('All','',first.next);assert.equal(second.players[0].id,id(24));assert(!JSON.stringify(second).includes('private-'));const result=await listPlayersPage('All','test600@');assert.equal(result.players[0].id,id(600));});
test('guest pages preserve complete search with stable duplicate-name cursor',async()=>{const first=await readGuestPage(globalThis.pageServices.db,'',null);assert.equal(first.rows.length,24);const second=await readGuestPage(globalThis.pageServices.db,'',first.next);assert.equal(second.rows[0].name,'Guest 024');assert.equal((await readGuestPage(globalThis.pageServices.db,'Guest 600',null)).rows[0].name,'Guest 600');});
test('fixture pages read 13 documents, search entire history and require admin',async()=>{const first=await fixturePage();assert.equal(first.rows.length,12);assert.equal(first.total,601);assert.deepEqual(reads.filter(([name])=>name==='events'),[['events',13]]);const next=await fixturePage('All','',first.next);assert.equal(next.rows[0].id,events[12].id);assert.equal((await fixturePage('All','Event 0')).rows[0].name,'Event 0');globalThis.pageAdmin=false;await assert.rejects(fixturePage(),/denied/);globalThis.pageAdmin=true});
