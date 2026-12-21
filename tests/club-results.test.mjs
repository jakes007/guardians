import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {makeRound,matches} from '../lib/fixtures.ts';
const hooks=registerHooks({resolve(path,context,next){
  return next((path==='./fixtures'||path==='./scoring')?path+'.ts':path,context);
}});
const {clubResults}=await import('../lib/club-results.ts');
hooks.deregister();
const names={a:'Ann',b:'Ben',c:'Cal',d:'Dee'};
function event(r,results){
  return {name:'Club',start:'2026-12-17T19:30',plan:{rounds:[r],guests:{guest:'Guest'},excluded:[],season:[10,7,5,2]},history:{0:{finished:true,manual:{},results}}};
}
test('only eligible players rank and partial events award no season points',()=>{
  const r=makeRound(['a','b','guest','c']);
  const e=event(r,Object.fromEntries(matches(r).map(m=>[m.key,{a:1,b:0}])));
  e.plan.excluded=['c'];e.history[0].finished=false;
  const data=clubResults([e],names);
  assert.equal(data.results[0].rounds[0].games.length,6);
  assert.deepEqual(data.rankings[0].rows.map(p=>p.name).sort(),['Ann','Ben']);
  assert.equal(data.rankings[0].points,false);
  r.stats=false;
  assert.equal(clubResults([e],names).rankings.length,0);
});
test('final placement and third place determine season awards once',()=>{
  const r=makeRound(Object.keys(names),'Knockout');
  r.third=true;r.stages.push({name:'Third place',legs:1,best:false});
  const e=event(r,{k0:{a:1,b:0},k1:{a:1,b:0},k2:{a:1,b:0},k3:{a:1,b:0}});
  const table=clubResults([e],names).rankings[0];
  assert.deepEqual(table.rows.map(p=>p.points),[10,7,5,2]);
  assert.equal(table.rows[0].name,'Ann');
  assert.equal(table.rows[2].name,'Dee');
});

test('a maximum counts once, checkout darts and corrected scores carry into the rankings',()=>{
  const r=makeRound(['a','b']);
  const e=event(r,{'0-0':{a:1,b:0}});
  const visits=[180,140,140,100,100,180,81];
  e.history[0].logs={'0-0':{legs:[{starter:0,visits,checkout:2}]}};
  const data=clubResults([e],names);
  const p=data.rankings[0].rows[0];
  assert.deepEqual(p.stats,{tons:1,big:1,max:1,high:81,darts:11,best:180,total:501,firstPoints:420,firstDarts:9,fastest:11,finishes:1,visits:4,sixties:1});
  assert.equal(data.results[0].rounds[0].games[0].stats[1].darts,9);
  visits[1]=120;
  assert.equal(clubResults([e],names).rankings[0].rows[1].stats.big,0);
});

test('average breaks standings ties before name and identical stats share rank',()=>{
  const r=makeRound(['a','b','c','d']);
  const [one,two]=matches(r);
  const e=event(r,{[one.key]:{a:1,b:0},[two.key]:{a:1,b:0}});
  const stats={tons:1,big:1,max:0,darts:15,high:81,best:140,total:501,firstPoints:300,firstDarts:9,fastest:15,finishes:1,visits:5,sixties:0};
  const labels={...names,[one.a]:'Aaron',[two.a]:'Zed'};
  e.history[0].totals={[one.key]:[stats,stats],[two.key]:[{...stats,darts:12},stats]};
  const table=clubResults([e],labels).rankings[0].rows;
  assert.equal(table[0].name,'Zed');
  assert.deepEqual(table.map(p=>p.rank),[1,2,3,3]);
});
