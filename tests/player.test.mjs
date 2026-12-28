import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {makeRound} from '../lib/fixtures.ts';
const a='a'.repeat(36),b='b'.repeat(36);
let user,reads=0,logs=0,additionalFixture=false;
const doc=(data,id='0')=>({id,exists:true,get:key=>typeof key==='string'?data[key]:data.shares[key.id]});
const ref={collection:name=>({doc:id=>({name,id})})};
const db={
  collection(name){
    reads++;
    return {...ref.collection(name),where(field,op,value){
      if(field==='cents'){
        assert.deepEqual([name,op,value],['clubLedger','!=',0]);
        return {select:(...fields)=>{
          assert(!fields.includes('shares'));
          return {get:async()=>({docs:[
            doc({category:'Member subs',day:'2026-12-03',created:3,names:{[a]:'Alex Smith'},cents:1500,kind:'Payment',note:'private'}),
            doc({category:'Other',day:'2026-12-02',created:2,cents:-400,note:'Lights'}),
            doc({category:'Wine bill',cents:0}),doc({cents:700,voidedAt:123})
          ]})};
        }};
      }
      if(name==='clubLedger'){
        assert.equal(field.id,user);assert.equal(op,'!=');assert.equal(value,null);
        return {select:first=>{
          assert.equal(first.id,user);
          return {get:async()=>({docs:[
            doc({shares:{[a]:850,[b]:9999},day:'2026-12-09',category:'Wine bill',created:1,note:'private'}),
            doc({shares:{[a]:501,[b]:199},category:'Member subs',voidedAt:1234}),...(additionalFixture?[doc({shares:{[a]:1235,[b]:9999},category:'Member subs',day:'2026-12-10',created:4,kind:'Additional charge',note:'Oche fee'})]:[])]})};
        }};
      }
      assert.deepEqual([name,field,op,value],['events','ids','array-contains',user]);
      return {select:()=>({get:async()=>({docs:[{...doc({start:'2026-12-09T19:00',name:'League',plan:{guests:{},rounds:[makeRound([a,b])]}}),ref}]})})};
    }};
  },
  async getAll(first){
    if(first.name==='rounds')return [doc({started:1,results:{'0-0':{a:1,b:0}}})];
    if(first.name==='games'){logs++;return [doc({legs:[{starter:0,visits:[180,140,140,100,100,180,81],checkout:2}]})]}
    assert.equal(first.id,user===a?b:a);
    return [doc({firstName:'Same',surname:'Name',email:'private'},first.id)];
  }
};
globalThis.guardiansTest={db,signedIn:()=>!!user,member:()=>{if(!user)throw Error('denied');return {playerId:user,name:'Same Name',email:'private'}}};
const hooks=registerHooks({resolve(path,ctx,next){
  if(path==='server-only')return next('data:text/javascript,export{}',ctx);
  if(path==='firebase-admin/firestore')return next('data:text/javascript,export class FieldPath{constructor(field,id){this.id=id}}',ctx);
  if(path==='@/lib/guardians')return next('data:text/javascript,export const currentPlayer=()=>globalThis.guardiansTest.signedIn(),requireAdmin=()=>{throw Error("admin required")},services=()=>globalThis.guardiansTest,requirePlayer=globalThis.guardiansTest.member',ctx);
  if(path.startsWith('@/lib/'))return next(new URL('../'+path.slice(2)+'.ts',import.meta.url).href,ctx);
  return next(['./club-results','./fixtures','./scoring','./stored-match-totals'].includes(path)?path+'.ts':path,ctx);
}});
const {playerData,previewData,readPlayerLedger}=await import('../app/player/data.ts');
const {clubStatement}=await import('../app/player/club.ts');
hooks.deregister();
test('no membership means no finance or event query',async()=>{
  await assert.rejects(playerData(),/denied/);
  await assert.rejects(previewData(a),/admin required/);
  await assert.rejects(clubStatement(),/admin required/);
  assert.equal(reads,0);
});
test('same-name players receive only their own shares and visit totals even on a cache hit',async()=>{
  for(user of [a,b]){
    const data=await playerData();
    assert.equal(data.entries.length,1);
    assert.equal(data.entries[0].cents,user===a?850:9999);
    assert.equal(data.events[0].games[0].stats.darts,user===a?11:9);
    assert.equal(data.events[0].games[0].won,user===a?1:0);
    assert(!JSON.stringify(data).includes('private'));
    assert(!JSON.stringify(data).includes(user));
  }
  assert.equal(logs,1);
});

test('club statement exposes cash flow without personal shares, opening debts or voids',async()=>{
  user=a;
  const entries=await clubStatement();
  assert.deepEqual(entries.map(r=>[r.category,r.cents]),[['Lights',-400],['Alex Smith | Member subs',1500]]);
  assert(!JSON.stringify(entries).includes('private'));
});

test('additional charge statement exposes only the requested members share and its public description with one query',async()=>{
 user=a;additionalFixture=true;const before=reads;
 const ledger=await readPlayerLedger(db,a);assert.equal(reads,before+1);
 assert.equal(ledger.length,2);assert.equal(ledger[1].description,'Oche fee');assert.equal(ledger[1].cents,1235);assert.equal(ledger[1].category,'Member subs');
 assert.equal(ledger[0].description,undefined);assert(!JSON.stringify(ledger).includes('9999'));assert(!JSON.stringify(ledger).includes('private'));
 additionalFixture=false;
});
