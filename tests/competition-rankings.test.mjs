import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {makeRound,matches,groups,groupMatches,standings,stageNames} from '../lib/fixtures.ts';
const hook=registerHooks({resolve(name,ctx,next){
  if(['./club-results','./fixtures','./scoring'].includes(name))return next(name+'.ts',ctx);
  return next(name,ctx);
}});
const {competitionRanking,knockoutPlaces}=await import('../lib/competition-rankings.ts');
const {clubResults}=await import('../lib/club-results.ts');
hook.deregister();
const guest='guest-11111111-1111-4111-8111-111111111111';
const names={a:'Ann',b:'Ben',c:'Cal',d:'Dee',e:'Ellie',f:'Fred',g:'Gail',h:'Hector'};
const event=(rounds,history)=>({id:'fictional',name:'Sample tournament',start:'2026-12-23T19:00',plan:{rounds,guests:{[guest]:'Sample De Vos'},excluded:['b'],season:[10,7,5,2]},history});
const sheet=(results,finished=true,manual={})=>({results,finished,manual});
function complete(r,choose=m=>0){
  const results={};for(let n=0;n<100;n++){
    const m=matches(r,results).find(m=>m.a&&m.b&&!results[m.key]);
    if(!m)break;results[m.key]=choose(m)?{a:0,b:1}:{a:1,b:0};
  }
  return results;
}
test('competition guests and league-excluded players rank within their official round-robin groups',()=>{
  const r=makeRound(['a',guest,'b','c','d','e']);r.groups=2;r.points=true;r.win=3;r.tie=1;r.loss=0;r.stats=false;
  const results=complete(r,m=>m.a===guest?0:m.b===guest?1:0);
  const data=event([r],{0:sheet(results)});
  const comp=competitionRanking(data,names);
  assert.equal(comp.complete,true);
  assert.equal(comp.rounds[0].tables.length,2);
  for(const [i,table] of comp.rounds[0].tables.entries()){
    assert.deepEqual(table.rows.map(p=>[p.name,p.rank,p.points]),standings(r,groups(r)[i],groupMatches(r,groups(r)[i],i,results),results).map(p=>[names[p.id]||data.plan.guests[p.id],p.rank,p.points]));
  }
  assert.equal(comp.rounds[0].tables[0].rows[0].name,'Sample De Vos');
  assert.ok(comp.rounds[0].tables[0].rows[0].guest);
  assert.equal(clubResults([data],names).rankings.length,0);
  assert.doesNotMatch(JSON.stringify(comp),/guest-11111111/);
});
test('overall rankings use final knockout places rather than earlier wins and sum weighted event stats',()=>{
  const rr=makeRound(['a','b','c','d','e','f',guest,'g']);rr.groups=2;
  const ko=makeRound([guest,'a','b','c'],'Knockout');ko.third=true;ko.stages=stageNames('Knockout',4,true).map(name=>({name,legs:1,best:false}));
  const rrResults=complete(rr),koResults=complete(ko,m=>m.a===guest?0:m.b===guest?1:0);
  const s1=sheet(rrResults),s2=sheet(koResults);
  const stats={tons:0,big:0,max:0,darts:15,high:81,best:180,total:501,firstPoints:180,firstDarts:9,fastest:15,finishes:1,visits:5,sixties:0};
  for(const [r,s,darts] of [[rr,s1,15],[ko,s2,12]]){
    s.totals={};
    for(const m of matches(r,s.results))if(m.a===guest||m.b===guest)s.totals[m.key]=[{...stats,darts},{...stats,darts}];
  }
  const comp=competitionRanking(event([rr,ko],{0:s1,1:s2}),names);
  assert.equal(comp.overall[0].rows[0].name,'Sample De Vos');
  assert.deepEqual(comp.overall[0].rows.map(r=>r.rank),[1,2,3,4]);
  assert.equal(comp.overall[1].rows.every(r=>r.rank===null),true);
  const guestRow=comp.overall[0].rows[0];
  assert.equal(guestRow.played,5);
  assert.equal(guestRow.stats.darts,3*15+2*12);assert.equal(guestRow.stats.total,5*501);
  assert.ok(comp.rounds[1].filters.some(t=>t.title==='Final'));
  assert.ok(comp.rounds[1].filters.some(t=>t.title==='Third place'));
  const final=comp.rounds[1].filters.find(t=>t.title==='Final');
  assert.deepEqual(final.rows.map(r=>r.rank),[1,2]);
  assert.ok(final.rows.every(r=>r.played===1));
});
test('single elimination ties defeated semifinalists without a third-place match and never invents incomplete places',()=>{
  const r=makeRound(['a','b','c',guest],'Knockout');
  const first=matches(r)[0],partial={[first.key]:{a:1,b:0}};
  assert.equal(knockoutPlaces(r,matches(r,partial),partial).size,0);
  const ongoing=competitionRanking(event([r],{0:sheet(partial,false)}),names);
  assert.ok(ongoing.overall[0].rows.every(p=>p.rank===null));
  const completeResults=complete(r),places=knockoutPlaces(r,matches(r,completeResults),completeResults);
  assert.deepEqual([...places.values()],[1,2,3,3]);
});
test('double elimination determines champion after a grand-final reset and ties only equal elimination stages',()=>{
  const r=makeRound(['a','b','c',guest],'Double elimination');
  const grand=r.stages.length-2;
  const results=complete(r,m=>m.stage===grand?1:0);
  const list=matches(r,results),last=list.at(-1);
  assert.equal(last.stage,r.stages.length-1);
  const places=knockoutPlaces(r,list,results);
  assert.equal(places.get(last.a),1);assert.equal(places.get(last.b),2);
  assert.deepEqual([...places.values()],[1,2,3,4]);
});
