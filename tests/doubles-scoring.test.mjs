import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash,scryptSync} from 'node:crypto';
const base=new URL('../',import.meta.url);
const id='f'.repeat(64),uuid=n=>String(n).padStart(8,'0')+'-1111-4111-8111-'+String(n).padStart(12,'0');
const hash=v=>createHash('sha256').update(v).digest('hex');
let jar=new Map(),sameOrigin=true;globalThis.boardSignalEvents=[];
globalThis.doublesMocks={services:()=>({db:globalThis.doublesDb}),requireAdmin:async()=>({uid:'mock',name:'Admin'}),allowAttempt:async()=>true,digest:hash,secureCookie:{},sameOrigin:async()=>sameOrigin,headers:async()=>({get:()=>null}),cookies:async()=>{const requestJar=jar;return {get:k=>requestJar.has(k)?{value:requestJar.get(k)}:undefined,set:(k,v)=>requestJar.set(k,v)}},encrypt:v=>v,decrypt:v=>v};
const hook=registerHooks({resolve(name,ctx,next){
 if(['@/lib/guardians','@/lib/admin-security','next/headers','server-only'].includes(name))return {shortCircuit:true,url:'data:text/javascript,export const {services,requireAdmin,allowAttempt,digest,secureCookie,sameOrigin,headers,cookies,encrypt,decrypt}=globalThis.doublesMocks'};
 if(name==='@/lib/live-change')return {shortCircuit:true,url:'data:text/javascript,export const notifyLiveChange=async(records=false,presence=false)=>{globalThis.boardSignalEvents.push({records,presence})};export const afterLiveMutation=async(work,changed,history=true)=>{const result=await work;if(changed(result))await notifyLiveChange(history,history);return result}'};
 if(name.startsWith('@/lib/'))return next(new URL('lib/'+name.slice(6)+'.ts',base).href,ctx);
 if(name.startsWith('.')&&!name.endsWith('.ts')&&ctx.parentURL?.endsWith('.ts'))return next(name+'.ts',ctx);
 return next(name,ctx);
}});
const {makeRound,matches}=await import('../lib/fixtures.ts');
const {newGame,applyCommand,tally,replayVisits,fromVisits,memberFor}=await import('../lib/scoring.ts');
const {gameStats,clubResults}=await import('../lib/club-results.ts');
const {competitionRanking}=await import('../lib/competition-rankings.ts');
const {legFrame,combineFrames}=await import('../lib/match-stats.ts');
const {confirmedTotals}=await import('../lib/stored-match-totals.ts');
const {doublesPlan,activateDoublesScoring,startDoublesRound}=await import('../lib/doubles-scoring-store.ts');
const {availableEvents,join,liveRound,openMatch,record,reviewFrames}=await import('../app/board/actions.ts');
const {publicRound,spectatorFeed,publicMatchHistory,hasConnectedBoard}=await import('../lib/live-boards.ts');
const {finishRound,loadFixturePage}=await import('../app/admin/fixtures/actions.ts');
hook.deregister();

const round={...makeRound(['a','b']),doubles:true,game:101,legs:2};
const match=matches(round)[0];
const visit=(game,value,darts=0)=>applyCommand(game,{type:'visit',index:game.visits.length,value,darts},round,match);
test('Doubles shared balances, fixed ordered individual visits, alternating starters and history totals',()=>{
 let game=newGame();
 assert.throws(()=>visit(game,60),/order/i);
 game=applyCommand(game,{type:'lineup',first:[1,0],starter:0},round,match);
 game=visit(game,60);game=visit(game,20);game=visit(game,41,2);
 assert.deepEqual(tally(game,round,match).rows.map(r=>[r.player,r.member,r.value]),[[0,1,60],[1,0,20],[0,0,41]]);
 assert.deepEqual(tally(game,round,match).left,[0,81]);
 assert.throws(()=>applyCommand(game,{type:'lineup',first:[0,0],starter:0},round,match),/order/i);
 assert.throws(()=>applyCommand(game,{type:'swap'},round,match),/undo/i);
 assert.deepEqual(tally(applyCommand(game,{type:'undo'},round,match),round,match).left,[41,81]);
 const leg1={starter:game.starter,order:game.order,visits:game.visits,checkout:game.checkout};
 game=applyCommand(game,{type:'next'},round,match);assert.equal(game.starter,1);assert.deepEqual(game.order,[1,0]);assert.equal(memberFor(game,0),0);
 assert.throws(()=>applyCommand(game,{type:'switch'},round,match),/locked/);
 for(const value of [40,60,21])game=visit(game,value);
 game=visit(game,41,2);
 const legs=[leg1,{starter:game.starter,order:game.order,visits:game.visits,checkout:game.checkout}];
 const score=tally(game,round,match);assert.equal(score.finished,true);assert.deepEqual(score.legs,[2,0]);assert.deepEqual(score.points,[202,81]);assert.deepEqual(score.totalDarts,[10,9]);assert.equal(score.averages[0],60.6);
 assert.throws(()=>fromVisits([leg1,{...legs[1],order:[0,0]}],round,match),/order/);
 const stats=gameStats({legs},round,match,{a:2,b:0});assert.equal(stats[0].members[1].total,120);assert.equal(stats[0].members[0].total,82);assert.equal(stats[0].members[0].finishes,2);assert.equal(stats[0].members[0].darts,4);
 const frame=combineFrames(legs.map(l=>legFrame(l,round,match)));assert.equal(frame.members[0][1].points,120);assert.equal(frame.members[0][0].darts,4);
});
test('Doubles draw and double-in remain governed by the saved round rules',()=>{
 const r={...round,doubleIn:true,draw:true},m=matches(r)[0];
 let g=applyCommand(newGame(),{type:'lineup',first:[0,0],starter:0},r,m);
 assert.throws(()=>applyCommand(g,{type:'visit',index:0,value:1,darts:0},r,m),/double/);
 g=applyCommand(g,{type:'visit',index:0,value:0,darts:0},r,m);assert.equal(memberFor(g,1),0);
 const legs=[{starter:0,order:[0,0],visits:[60,0,41],checkout:2},{starter:1,order:[0,0],visits:[60,0,41],checkout:2}];
 assert.equal(fromVisits(legs,r,m).score.draw,true);
});
function fixture(format='Round robin',type='Doubles',active=0){
 const rosters=[1,2].map(n=>({rosterId:'team-'+uuid(n),rosterRevision:1,name:'Pair '+n,kind:type,members:[{id:uuid(n*10),name:'Player '+n+' A'},{id:uuid(n*10+1),name:'Player '+n+' B'}]}));
 const secret={salt:'a'.repeat(32),hash:scryptSync('test-password','a'.repeat(32),32,{N:16384}).toString('hex'),sealed:'test-only'};
 return {name:'Fictional doubles',start:'2026-12-24T19:00',status:active>=0?'Live':'Draft',active,revision:3,participantType:type,format,published:true,scheduleStartedAt:active>=0?12345:null,boards:[1],teamBoardSecret:secret,teamDraft:{format,boards:[1],groups:1,qualifiers:2,third:false,rosters,rules:{'Round robin':{legs:2,best:false,draw:false,points:false,win:2,tie:1,loss:0,stages:{},game:101}}}};
}
function setup(event){
 const root='events/'+id,rows=new Map([[root,event]]),reads=[],writes=[];
 const snap=p=>({id:p.split('/').at(-1),ref:ref(p),exists:rows.has(p),get:k=>k.split('.').reduce((v,key)=>v?.[key],rows.get(p)),data:()=>rows.get(p)});
 const collection=p=>({doc:key=>ref(p+'/'+key),where:()=>collection(p),select:()=>collection(p),get:async()=>{const keys=[...rows.keys()].filter(k=>k.startsWith(p+'/')&&k.split('/').length===p.split('/').length+1);reads.push(...keys);return {docs:keys.map(snap),empty:!keys.length}}});
 const ref=p=>({path:p,id:p.split('/').at(-1),collection:k=>collection(p+'/'+k),get:async()=>{reads.push(p);return snap(p)}});
 function update(r,v){writes.push(r.path);rows.set(r.path,{...rows.get(r.path),...structuredClone(v)})}
 const db={doc:ref,collection,getAll:async(...refs)=>refs.filter(r=>r.path).map(r=>{reads.push(r.path);return snap(r.path)}),runTransaction:async fn=>fn({get:r=>r.get(),getAll:async(...refs)=>db.getAll(...refs),create:(r,v)=>{assert.ok(!rows.has(r.path));update(r,v)},update,set:(r,v,options)=>{if(options?.merge){const old=rows.get(r.path);update(r,{...v,...(v.actions?{actions:{...old?.actions,...v.actions}}:{})})}else{writes.push(r.path);rows.set(r.path,structuredClone(v))}},delete:r=>{writes.push(r.path);rows.delete(r.path)}})};
 globalThis.doublesDb=db;jar=new Map();return {db,root,rows,reads,writes};
}
test('Existing active schedule becomes a real scoring round; board, live bracket, logs, stats and records share the same document',async()=>{
 const f=fixture(),m=setup(f),{db,root,rows,reads,writes}=m;
 assert.equal((await availableEvents()).length,0);
 reads.length=0;writes.length=0;
 assert.equal(await activateDoublesScoring(db,id,'mock',3),'');
 assert.deepEqual(reads,[root,root+'/rounds/0']);assert.deepEqual(writes,[root+'/rounds/0',root]);
 assert.equal(rows.get(root+'/rounds/0').started,12345);
 assert.notEqual(await activateDoublesScoring(db,id,'mock',3),'');
 assert.equal((await loadFixturePage(id)).kind,'doubles');
 assert.equal((await availableEvents())[0].id,id);assert.equal(await join(id,1,'wrong'),false);assert.equal(await join(id,1,'test-password'),true);
 assert.equal(await hasConnectedBoard(),true);
 let live=await liveRound(id);assert.equal(live.r.doubles,true);
 const key=matches(live.r)[0].key;assert.equal(await openMatch(id,0,key,live.revision),true);
 async function cmd(command){live=await liveRound(id);const c=live.current;assert.equal(await record(id,0,key,c.token,c.version,command),true)}
 await cmd({type:'lineup',first:[1,0],starter:0});await cmd({type:'visit',index:0,value:60,darts:0});
 let feed=await spectatorFeed(),board=feed[0].boards[0];assert.equal(board.detail.rows[0].member,1);assert.equal(board.detail.thrower,0);assert.equal(board.detail.nextThrower,0);assert.deepEqual(board.left,[41,101]);assert.ok(board.members[0][1].endsWith('B'));
 const json=JSON.stringify(feed);assert.doesNotMatch(json,/test-password|test-only|owner|team-000|token/);
 await cmd({type:'exit'});live=await liveRound(id);assert.equal(live.current.paused,true);await cmd({type:'resume'});
 await cmd({type:'visit',index:1,value:20,darts:0});await cmd({type:'visit',index:2,value:41,darts:2});
 const publicId=(await spectatorFeed())[0].boards[0].detail.id;
 assert.equal((await publicRound(id)).rounds[0].liveScores[key].a,1);
 await cmd({type:'undo'});await cmd({type:'visit',index:2,value:41,darts:2});await cmd({type:'next'});
 const history=await publicMatchHistory(id,0,publicId);assert.equal(history.frames.length,1);assert.equal(history.frames[0].members[0][1].points,60);
 await cmd({type:'visit',index:0,value:40,darts:0});await cmd({type:'visit',index:1,value:60,darts:0});await cmd({type:'visit',index:2,value:21,darts:0});await cmd({type:'visit',index:3,value:41,darts:2});await cmd({type:'finish'});
 const row=rows.get(root+'/rounds/0');assert.deepEqual(row.results[key],{a:2,b:0,avgA:60.6,avgB:27});
 assert.equal(await finishRound(id,0),true);assert.equal(rows.get(root).status,'Round complete');
 const report=await publicMatchHistory(id,0,publicId);assert.equal(report.completed,true);assert.equal(report.frames.length,2);
 rows.get(root).publicHidden=true;assert.equal(await publicMatchHistory(id,0,publicId),null);const priorWrites=writes.length;const review=await reviewFrames(id,0,publicId);assert.deepEqual(review,report.frames);assert.equal(writes.length,priorWrites);assert.equal(await reviewFrames(id,0,publicId+'x'),null);assert.equal(await reviewFrames(id,1,publicId),null);const savedJar=new Map(jar);jar.clear();assert.equal(await reviewFrames(id,0,publicId),null);jar=savedJar;const oldLast=row.lastResult[1];row.lastResult[1]='other-match';assert.equal(await reviewFrames(id,0,publicId),null);row.lastResult[1]=oldLast;rows.get(root).publicHidden=false;
 const plan=rows.get(root).plan;const savedMatch=matches(plan.rounds[0]).find(v=>v.key===key);const savedLog=rows.get(root+'/games/12345_'+key);
 assert.deepEqual(confirmedTotals(row.totalsV1[key],plan.rounds[0],savedMatch,row.results[key]),gameStats(savedLog,plan.rounds[0],savedMatch,row.results[key]));
 assert.equal(confirmedTotals(row.totalsV1[key],plan.rounds[0],savedMatch,{...row.results[key],a:1}),undefined);
 const event={id,name:f.name,start:f.start,plan,history:{0:{finished:true,manual:{},results:row.results,logs:{[key]:rows.get(root+'/games/12345_'+key)}}}};
 const results=clubResults([event],{});assert.equal(results.results[0].rounds[0].games[0].a,2);assert.equal(results.rankings.length,0);
 const rank=competitionRanking(event,{});assert.equal(rank.participantType,'Doubles');assert.equal(rank.overall[0].rows[0].rank,1);assert.equal(rank.overall[0].rows[0].guest,false);
 assert.ok(!reads.some(p=>p.startsWith('players/')||p.startsWith('teamRosters/')));
});
test('Combined doubles competition derives knockout qualifiers after completion only; Teams never activate',async()=>{
 const f=fixture('Both','Doubles',-1),m=setup(f);
 assert.equal(await activateDoublesScoring(m.db,id,'mock',3),'');
 const saved=m.rows.get(m.root);assert.equal(saved.plan.rounds[1].vacant.length,2);
 assert.notEqual(await startDoublesRound(m.db,id,'mock',4,1),'');
 const row=m.rows.get(m.root+'/rounds/0'),r=saved.plan.rounds[0],game=matches(r)[0];row.results[game.key]={a:0,b:2};row.finished=123;
 saved.active=-1;saved.status='Round complete';
 assert.equal(await startDoublesRound(m.db,id,'mock',4,1),'');assert.equal(m.rows.get(m.root).plan.rounds[1].order[0],game.b);
 const teams=setup(fixture('Round robin','Teams',-1));assert.notEqual(await activateDoublesScoring(teams.db,id,'mock',3),'');assert.equal(teams.writes.length,0);
});

test('Three independent stations share a round read and write without merging their score histories',async()=>{
 const ids=Array.from({length:6},(_,i)=>uuid(i+1)),r=makeRound(ids);
 const {root,rows,reads,writes}=setup({status:'Live',active:0,boards:[1,2,3],secret:{salt:'test'},plan:{rounds:[r]}});
 const claims={},games=matches(r).slice(0,3),roundPath=root+'/rounds/0';
 const sessions=games.map(({key},i)=>{
   const board=i+1,raw=board+'.'+'a'.repeat(64);
   rows.set(root+'/stations/'+board,{owner:hash(raw),salt:'test',seen:Date.now(),expires:Date.now()+60000});
   claims[key]={board,version:0,token:'board'+board,game:newGame()};
   return raw;
 });
 rows.set(roundPath,{started:1,claims,results:{},manual:{}});
 function submit(i,version=0){
   jar=new Map([['__Host-board-'+id,sessions[i]]]);
   const key=games[i].key;
   return record(id,0,key,claims[key].token,version,{type:'visit',index:0,value:[180,140,100][i],darts:0});
 }
 assert.deepEqual(await Promise.all([0,1,2].map(i=>submit(i))),[true,true,true]);
 assert.equal(reads.length,5);
 assert.equal(writes.length,4);
 assert.equal(writes.filter(path=>path===roundPath).length,1);
 assert.deepEqual(games.map(({key})=>rows.get(roundPath).claims[key].game.visits),[[180],[140],[100]]);
 assert.equal(await submit(0),false);
 assert.equal(writes.length,4);
});

test('board heartbeat or visit returning after idle invalidates presence without additional Firestore operations',async()=>{
 const r=makeRound(['a','b']),key=matches(r)[0].key;
 const {root,rows,reads,writes}=setup({status:'Live',active:0,revision:1,boards:[1],secret:{salt:'test'},plan:{name:'Synthetic',guests:{a:'Test A',b:'Test B'},boards:[1],rounds:[r]}});
 const raw='1.'+'a'.repeat(64),station=root+'/stations/1',roundPath=root+'/rounds/0',token='sample';
 rows.set(station,{owner:hash(raw),salt:'test',seen:Date.now()-46000,expires:Date.now()+600000});
 rows.set(roundPath,{started:1,claims:{[key]:{board:1,token,version:0,game:newGame()}},results:{},manual:{}});
 jar=new Map([['__Host-board-'+id,raw]]);
 assert.equal(await hasConnectedBoard(),false);reads.length=0;writes.length=0;globalThis.boardSignalEvents.length=0;
 const state=await liveRound(id,1);assert.equal(state.board,1);
 assert.equal(reads.length,3);assert.deepEqual(writes,[station]);assert.deepEqual(globalThis.boardSignalEvents,[{records:false,presence:true}]);
 assert.equal(await hasConnectedBoard(),true);
 reads.length=0;writes.length=0;globalThis.boardSignalEvents.length=0;
 await liveRound(id,1);assert.equal(reads.length,3);assert.deepEqual(writes,[]);assert.deepEqual(globalThis.boardSignalEvents,[]);
 rows.get(station).seen=Date.now()-46000;reads.length=0;writes.length=0;globalThis.boardSignalEvents.length=0;
 assert.equal(await record(id,0,key,token,0,{type:'visit',index:0,value:60,darts:0}),true);
 assert.equal(reads.length,3);assert.equal(writes.length,3);assert.deepEqual(globalThis.boardSignalEvents,[{records:false,presence:true}]);
 reads.length=0;writes.length=0;globalThis.boardSignalEvents.length=0;
 assert.equal(await record(id,0,key,token,1,{type:'visit',index:1,value:60,darts:0}),true);
 assert.equal(reads.length,3);assert.equal(writes.length,2);assert.deepEqual(globalThis.boardSignalEvents,[{records:false,presence:false}]);
});
