export type Kind='Round robin'|'Knockout'|'Double elimination';
export type Stage={name:string;legs:number;best:boolean};
export type Result={a:number;b:number;avgA?:number;avgB?:number};
export type Round={
  doubles?:boolean;
  vacant?:number[];
  kind:Kind;order:string[];sizes?:number[];disabled?:string[];
  pairings?:Record<string,{key:string;a:string}>;groups:number;count:number;placement:string;
  game:number;doubleIn:boolean;legs:number;best:boolean;draw:boolean;points:boolean;
  win:number;tie:number;loss:number;showOrder:boolean;averages:boolean;stats:boolean;
  auto:boolean;third:boolean;stages:Stage[];
};
export type Plan={lineups?:Record<string,string[]>;name:string;details:string;boards:number[];guests:Record<string,string>;excluded:string[];season:number[];rounds:Round[]};
export type Names=Record<string,string>;
export type Results=Record<string,Result>;
export type Match={key:string;number:number;a:string;b:string;stage:number;label:string};
export const kinds:Kind[]=['Round robin','Knockout','Double elimination'];
export const fixtureFormats=['Round robin','Knockout','Double elimination','Both'] as const;
export type FixtureFormat=typeof fixtureFormats[number];
export const isFixtureFormat=(value:unknown):value is FixtureFormat=>fixtureFormats.some(format=>format===value);
export const isSinglesEvent=(value:unknown)=>value===undefined||value===null||value==='Singles';
export const isScoringEvent=(value:unknown)=>isSinglesEvent(value)||value==='Doubles';
export const sizeFor=(count:number)=>2**Math.ceil(Math.log2(count));
export function stageNames(kind:Kind,count:number,third:boolean){
  const n=Math.log2(sizeFor(count));
  const names=Array.from({length:n},(_,i)=>['Final','Semi-final','Quarter-final'][n-i-1]||'Top '+2**(n-i));
  if(kind==='Double elimination'){
    for(let i=0;i<names.length;i++)names[i]='Winners '+names[i];
    names.push(...Array.from({length:2*n-2},(_,i)=>'Losers '+(i+1)),'Grand final','Reset final');
  }else if(third&&count>=4)names.push('Third place');
  return names;
}
export function makeRound(order:string[],kind:Kind='Round robin'):Round{
  return {kind,order,groups:Math.max(1,Math.ceil(order.length/6)),count:order.length,placement:'Manual',
    game:501,doubleIn:false,legs:1,best:false,draw:false,points:false,win:2,tie:1,loss:0,
    showOrder:true,averages:true,stats:true,auto:true,third:false,
    stages:stageNames(kind,order.length,false).map(name=>({name,legs:1,best:false}))};
}
export function emptyDraw(order:string[],kind:Kind){
  return {...makeRound(order,kind),vacant:order.map((_,i)=>i)};
}
export function sourceRound(rounds:Round[],index:number){
  return rounds[index].kind==='Round robin'?-1:rounds.slice(0,index).map(r=>r.kind).lastIndexOf('Round robin');
}
export function rankedDraw(source:Round,results:Results,pool:string[]){
  const rows=groups(source).flatMap((ids,g)=>{
    const games=groupMatches(source,ids,g,results);
    return standings(source,ids,games,results).map(row=>{
      const averages=games.flatMap(m=>{
        const result=results[m.key];
        const avg=m.a===row.id?result?.avgA:m.b===row.id?result?.avgB:undefined;
        return avg==null?[]:[avg];
      });
      return {...row,avg:averages.reduce((sum,v)=>sum+v,0)/(averages.length||1)};
    });
  }).filter(row=>pool.includes(row.id)&&!source.disabled?.includes(row.id));
  rows.sort((a,b)=>a.rank-b.rank||b.points-a.points||(b.won-b.lost)-(a.won-a.lost)||b.won-a.won||b.avg-a.avg);
  return rows.map(row=>row.id);
}

export function groups(r:Round){
  if(r.sizes?.length===r.groups&&r.sizes.reduce((a,b)=>a+b,0)===r.order.length){
    let offset=0;
    return r.sizes.map(size=>r.order.slice(offset,offset+=size));
  }
  const n=r.order.length;
  return Array.from({length:r.groups},(_,i)=>r.order.slice(Math.ceil(i*n/r.groups),Math.ceil((i+1)*n/r.groups)));
}
export function schedule(ids:string[],g:number){
  const ring=Array.from({length:ids.length+ids.length%2},(_,i)=>ids[i]||''),matches:Match[]=[];
  // Keep the opening games in adjacent pairs on four-player boards.
  if(ring.length===4)ring.splice(0,4,ring[0],ring[3],ring[2],ring[1]);
  for(let i=1;i<ring.length;i++){
    for(let j=0;j<ring.length/2;j++){
      const a=ring[j],b=ring[ring.length-1-j];
      if(a&&b)matches.push({key:g+'-'+matches.length,a,b,number:matches.length+1,stage:0,label:'Group '+String.fromCharCode(65+g)});
    }
    ring.splice(1,0,ring.pop()!);
  }
  return matches;
}
const pair=(a:string,b:string)=>[a,b].sort().join(':');
export function groupMatches(r:Round,ids:string[],g:number,results:Results={}){
  const list=schedule(ids,g);
  let number=0;
  return list.map(m=>{
    const saved=r.pairings?.[pair(m.a,m.b)];
    if(!saved)return m;
    return {...m,key:saved.key,a:saved.a,b:saved.a===m.a?m.b:m.a};
  }).filter(m=>results[m.key]||!r.disabled?.some(id=>m.a===id||m.b===id))
    .map(m=>({...m,number:++number}));
}

// Keep score keys and player sides stable while the circle schedule changes.
export function preservePairs(before:Round,after:Round,results:Results){
  const existing=new Map(matches(before,results).map(m=>[pair(m.a,m.b),m]));
  const reserved=new Set([...existing.values()].map(m=>m.key));
  const pairings:NonNullable<Round['pairings']>={};
  let sequence=0;
  for(const m of groups(after).flatMap(schedule)){
    const id=pair(m.a,m.b),old=existing.get(id);
    let key=old?.key||m.key;
    while(!old&&reserved.has(key))key='p'+sequence++;
    reserved.add(key);
    if(key!==m.key||old&&old.a!==m.a)pairings[id]={key,a:old?.a||m.a};
  }
  return {...after,pairings};
}
// Display totals include in-progress legs without changing official standings.
export function fixtureLegTotals(matches:Match[],results:Results,live:Results={}){
  const totals:Record<string,{won:number;lost:number}>={};
  for(const m of matches){
    const score=results[m.key]??live[m.key];
    if(!score||!m.a||!m.b)continue;
    const a=totals[m.a]??={won:0,lost:0},b=totals[m.b]??={won:0,lost:0};
    a.won+=score.a;a.lost+=score.b;b.won+=score.b;b.lost+=score.a;
  }
  return totals;
}

export function standings(r:Round,ids:string[],matches:Match[],results:Results){
  const rows=ids.map(id=>{
    let w=0,l=0,d=0,won=0,lost=0;
    for(const m of matches){
      const score=results[m.key];
      if(!score||(m.a!==id&&m.b!==id))continue;
      const [a,b]=m.a===id?[score.a,score.b]:[score.b,score.a];
      won+=a;lost+=b;if(a>b)w++;else if(b>a)l++;else d++;
    }
    return {id,w,l,d,won,lost,points:r.points?w*r.win+l*r.loss+d*r.tie:w,rank:0};
  });
  const compare=(a:typeof rows[number],b:typeof rows[number])=>b.points-a.points||(b.won-b.lost)-(a.won-a.lost)||b.won-a.won;
  rows.sort(compare);
  rows.forEach((row,i)=>row.rank=i&&!compare(row,rows[i-1])?rows[i-1].rank:i+1);
  return rows;
}

// A null slot is a bye. An empty string is waiting for a previous result.
export function bracket(r:Round,results:Results={},manual:Record<string,string>={}){
  const list:Match[]=[];
  type Slot=string|null;
  const play=(a:Slot,b:Slot,stage:number):[Slot,Slot]=>{
    if(a===null||b===null)return [a??b,null];
    const key='k'+list.length;
    list.push({key,number:list.length+1,a,b,stage,label:r.stages[stage].name});
    const score=results[key];
    const winner=r.auto?(score?(score.a>score.b?a:b):''):manual[key]||'';
    return [winner,winner?(winner===a?b:a):''];
  };
  let seeds=[1,2];
  while(seeds.length<r.count){const total=seeds.length*2+1;seeds=seeds.flatMap(v=>[v,total-v])}
  let pool:Slot[]=seeds.map(v=>v<=r.count?r.order[v-1]:null);
  const losers:Slot[][]=[];
  let stage=0;
  function pairs(slots:Slot[],index:number){
    const wins:Slot[]=[],loss:Slot[]=[];
    for(let i=0;i<slots.length;i+=2){
      const [w,l]=play(slots[i],slots[i+1],index);wins.push(w);loss.push(l);
    }
    return {wins,loss};
  }
  while(pool.length>1){
    const {wins,loss}=pairs(pool,stage++);pool=wins;losers.push(loss);
  }
  if(r.kind==='Double elimination'){
    let lower=losers[0];
    for(let i=1;i<losers.length;i++){
      lower=pairs(lower,stage++).wins;
      const incoming=losers[i].slice().reverse();
      lower=lower.map((a,j)=>play(a,incoming[j],stage)[0]);stage++;
    }
    const [winner]=play(pool[0],lower[0],stage++);
    if(winner&&winner===lower[0])play(pool[0],lower[0],stage);
  }else if(r.third&&r.count>=4)play(losers.at(-2)![0],losers.at(-2)![1],stage);
  return list;
}
export function matches(r:Round,results:Results={},manual:Record<string,string>={}){
  return r.kind==='Round robin'?groups(r).flatMap((ids,g)=>groupMatches(r,ids,g,results)):bracket(r,results,manual);
}
export function validPlan(p:Plan,ids:string[]){
  const int=(x:number,min=0,max=9999)=>Number.isInteger(x)&&x>=min&&x<=max;
  const title=(s:string,n=80)=>typeof s==='string'&&!!s.trim()&&s.length<=n;
  const distinct=(a:unknown[])=>Array.isArray(a)&&new Set(a).size===a.length;
  const roster=[...ids,...Object.keys(p.guests)];
  return !p.lineups&&title(p.name)&&typeof p.details==='string'&&p.details.length<=1000&&roster.length<=64&&distinct(roster)&&
    Object.entries(p.guests).every(([id,v])=>/^guest-[a-f0-9-]{36}$/.test(id)&&title(v))&&
    distinct(p.boards)&&p.boards.length>0&&p.boards.every(b=>int(b,1,3))&&
    distinct(p.excluded)&&p.excluded.every(id=>roster.includes(id))&&
    Array.isArray(p.season)&&p.season.length<=64&&p.season.every(v=>int(v))&&
    Array.isArray(p.rounds)&&p.rounds.length>0&&p.rounds.length<=16&&p.rounds.every(r=>
      (r.vacant===undefined||distinct(r.vacant)&&r.vacant.every(n=>int(n,0,r.order.length-1)))&&
      !r.doubles&&kinds.includes(r.kind)&&distinct(r.order)&&r.order.length>=2&&r.order.every(id=>roster.includes(id))&&
      int(r.count,2,r.order.length)&&int(r.groups,1,r.sizes?r.order.length:Math.floor(r.order.length/2))&&
      (!r.sizes||Array.isArray(r.sizes)&&r.sizes.length===r.groups&&r.sizes.every(n=>int(n,1,64))&&r.sizes.reduce((a,b)=>a+b,0)===r.order.length)&&
      (!r.disabled||distinct(r.disabled)&&r.disabled.every(id=>r.order.includes(id)))&&
      ['Manual','Shuffle','Rank bands'].includes(r.placement)&&int(r.game,101,9901)&&r.game%100===1&&
      int(r.legs,1,99)&&[r.win,r.loss,r.tie].every(v=>int(v))&&
      [r.doubleIn,r.best,r.draw,r.points,r.showOrder,r.averages,r.stats,r.auto,r.third].every(v=>typeof v==='boolean')&&
      Array.isArray(r.stages)&&r.stages.length===stageNames(r.kind,r.count,r.third).length&&
      r.stages.every(s=>title(s.name,40)&&int(s.legs,1,99)&&typeof s.best==='boolean'));
}


export function validScore(r:Round,m:Match,score:Result){
  if(!score||Object.keys(score).some(k=>!['a','b','avgA','avgB'].includes(k)))return false;
  const {legs,best}=r.kind==='Round robin'?r:r.stages[m.stage];
  const target=best?Math.floor(legs/2)+1:legs;
  const {a:x,b:y,avgA,avgB}=score;
  if(![x,y].every(v=>Number.isInteger(v)&&v>=0&&v<=target)||[avgA,avgB].some(v=>v!==undefined&&(!Number.isFinite(v)||v<0||v>180)))return false;
  return x===y?r.kind==='Round robin'&&r.draw&&x>0&&x+y===(best?legs:2*legs-2):Math.max(x,y)===target&&(!best||x+y<=legs);
}

// Never apply an existing score to different opponents after a knockout correction.
export function correctedResults(r:Round,previous:Results,results:Results){
  const automatic={...r,auto:true};
  const before=matches(automatic,previous),after=matches(automatic,results);
  if(before.length!==after.length||after.some((m,i)=>m.a!==before[i].a||m.b!==before[i].b))
    return {changedPairing:true,error:'That winner change would alter a later match. Keep the original winner to preserve those results.'};
  if(after.length!==Object.keys(results).length||after.some(m=>!validScore(r,m,results[m.key])))
    return {error:'Check all scores against the leg and draw settings.'};
  const manual:Names={};
  if(!r.auto&&r.kind!=='Round robin')for(const m of after)manual[m.key]=results[m.key].a>results[m.key].b?m.a:m.b;
  return {error:'',manual};
}

// Replace internal player IDs with round-local slots before publishing the grid.
export function publicSheet(r:Round,names:Names,results:Results,manual:Names,claims:Record<string,{board:number}>,live:Results={}){
  const order=r.kind==='Round robin'?r.order:r.order.slice(0,r.count);
  const slots=new Map(order.map((id,i)=>[id,'s'+i]));
  const slot=(id:string)=>slots.get(id)||'';
  const {kind,sizes,groups,count,game,doubleIn,legs,best,draw,points,win,tie,loss,showOrder,averages,auto,third}=r;
  const view:Round={...(r.doubles?{doubles:true}:{}),kind,sizes,groups,count,game,doubleIn,legs,best,draw,points,win,tie,loss,showOrder,averages,auto,third,
    order:order.map(slot),disabled:r.disabled?.map(slot),placement:'',stats:false,
    stages:r.stages.map(({name,legs,best})=>({name,legs,best})),pairings:{}};
  const scores:Results={},liveScores:Results={},advances:Names={},boards:Record<string,{board:number}>={};
  for(const {a,b,key} of matches(r,results,manual)){
    if(kind==='Round robin')view.pairings![pair(slot(a),slot(b))]={key,a:slot(a)};
    if(results[key]){
      const score=results[key];
      scores[key]={a:score.a,b:score.b,...(averages&&score.avgA!=null?{avgA:score.avgA}:{}),...(averages&&score.avgB!=null?{avgB:score.avgB}:{})};
    }
    if(manual[key])advances[key]=slot(manual[key]);
    if(claims[key]){
      boards[key]={board:claims[key].board};
      const score=live[key];
      if(!results[key]&&score)liveScores[key]={a:score.a,b:score.b,...(averages&&score.avgA!=null?{avgA:score.avgA}:{}),...(averages&&score.avgB!=null?{avgB:score.avgB}:{})};
    }
  }
  const labels:Names=Object.fromEntries(order.map(id=>[slot(id),names[id]||'Removed player']));
  return {r:view,names:labels,results:scores,manual:advances,claims:boards,liveScores};
}

export function plannedLayout(r:Round){
  const {kind,count,groups,sizes,game,doubleIn,legs,best,draw,points,third,showOrder,averages}=r;
  return {kind,count,groups,sizes,game,doubleIn,legs,best,draw,points,third,showOrder,averages,
    places:kind==='Round robin'?r.order.length:count,
    stages:r.stages.map(({name,legs,best})=>({name,legs,best}))};
}

export function previewDraw(layout:ReturnType<typeof plannedLayout>){
  const {places,...settings}=layout;
  const order=Array.from({length:places},(_,i)=>'slot'+i);
  const r={...makeRound(order,settings.kind),...settings};
  const names:Names=Object.fromEntries(order.map(id=>[id,'To be decided']));
  return {r,names};
}
