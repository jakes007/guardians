import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {makeRound,matches} from '../lib/fixtures.ts';

test('15 player night reads no game logs until requested and reuses stats', async t=>{
  const ids=Array.from({length:15},(_,i)=>String(i).padStart(36,'0'));
  const round=makeRound(ids);
  round.groups=1;
  const results=Object.fromEntries(matches(round).map(m=>[m.key,{a:1,b:0}]));
  const event={name:'Test',start:'2026-12-18T19:00',plan:{rounds:[round],guests:{},excluded:[],season:[]},status:'Round complete',revision:1};
  const sheet={started:123,finished:456,manual:{},results};
  const row={id:'0',get:k=>sheet[k]};
  const doc={id:'a'.repeat(64),updateTime:{seconds:1,nanoseconds:0},get:k=>event[k],ref:{collection:()=>({
    select:()=>({get:async()=>({docs:[row]})}),doc:id=>({id})
  })}};
  let logs=0;
  globalThis.testDb={
    collection:()=>({where:()=>({select:()=>({get:async()=>({docs:[doc]})})}),doc:id=>({id,get:async()=>({exists:true,get:k=>event[k]})})}),
    getAll:async(...args)=>args.slice(0,-1).map(({id})=>{
      if(id.startsWith('123_'))logs++;
      return {id,exists:true,get:k=>k==='legs'?[{starter:0,visits:[180,60,180,60,141],checkout:3}]:'Test'};
    })
  };
  const hook=registerHooks({resolve(path,ctx,next){
    if(path==='server-only'||path==='@/lib/guardians')return {shortCircuit:true,url:'data:text/javascript,export const services=()=>({db:globalThis.testDb})'};
    if(path.startsWith('@/lib/'))return next('../../lib/'+path.slice(6)+'.ts',ctx);
    return next(['./fixtures','./scoring','./club-results','./stored-match-totals'].includes(path)?path+'.ts':path,ctx);
  }});
  t.after(()=>{hook.deregister();delete globalThis.testDb});
  const {records,reportStats}=await import('../app/records/data.ts');
  const games=(await records('',false)).results[0].rounds[0].games;
  assert.equal(games.length,105);
  assert.equal(logs,0);
  assert.equal(await reportStats('2026','invalid'),null);
  assert.equal((await reportStats('2026',games[0].report))[0].max,2);
  await reportStats('2026',games[0].report);
  assert.equal(logs,1);
  event.publicHidden=true;assert.equal(await reportStats('2026',games[0].report),null);assert.equal(logs,1);event.publicHidden=false;
  assert.equal((await records('2026',true)).rankings[0].rows.length,15);
  assert.equal(logs,105);
  await records('2026',true);
  assert.equal(logs,105);
  const realNow=Date.now;try{const later=realNow()+11000;Date.now=()=>later;event.publicHidden=true;assert.deepEqual((await records('2026',false)).results,[]);assert.equal(logs,105)}finally{Date.now=realNow}
});
