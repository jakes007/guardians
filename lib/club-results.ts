import {matches,standings,type Plan,type Names,type Results,type Round,type Match} from './fixtures';
import {fromVisits,replayVisits,memberFor,type Command,type Leg} from './scoring';
export type Log={legs?:Leg[];actions?:Record<string,Command&{at:number;version:number}>};
export type Throws={members?:Throws[];tons:number;big:number;max:number;darts:number;high:number;best:number;total:number;firstPoints:number;firstDarts:number;fastest:number;finishes:number;visits:number;sixties:number};
const empty=():Throws=>({tons:0,big:0,max:0,darts:0,high:0,best:0,total:0,firstPoints:0,firstDarts:0,fastest:0,finishes:0,visits:0,sixties:0});
export function gameStats(log:Log|undefined,r:Round,m:Match,result:Results[string]){
  if(!log)return null;
  try{
    const legs=log.legs||replayVisits(Object.values(log.actions||{}),r,m);
    const {score}=fromVisits(legs,r,m);
    if(!score.finished||result.a!==score.legs[0]||result.b!==score.legs[1])return null;
    const entries=[empty(),empty()];
    if(r.doubles)entries.forEach(p=>p.members=[empty(),empty()]);
    for(const leg of legs){const visits=[[0,0],[0,0]];leg.visits.forEach((v,i)=>{
      const side=(leg.starter+i)%2,p=entries[side];
      const finish=leg.checkout&&i===leg.visits.length-1;
      p.visits++;
      if(i<6){p.firstPoints+=v;p.firstDarts+=finish?leg.checkout:3}
      if(finish){
        const darts=Math.floor(i/2)*3+leg.checkout;
        p.fastest=p.fastest?Math.min(p.fastest,darts):darts;
        p.finishes++;
      }
      if(v===180)p.max++;
      else if(v>=140)p.big++;
      else if(v>=100)p.tons++;
      else if(v>=60)p.sixties++;
      p.best=Math.max(v,p.best);
      if(leg.checkout&&i===leg.visits.length-1)p.high=Math.max(v,p.high);
      const member=memberFor(leg,i),individual=member==null?undefined:p.members?.[member];
      if(individual&&member!=null){const darts=finish?leg.checkout:3;individual.visits++;individual.total+=v;individual.darts+=darts;if(visits[side][member]++<3){individual.firstPoints+=v;individual.firstDarts+=darts}if(v===180)individual.max++;else if(v>=140)individual.big++;else if(v>=100)individual.tons++;else if(v>=60)individual.sixties++;individual.best=Math.max(individual.best,v);if(finish){individual.high=Math.max(individual.high,v);individual.finishes++}}
    })}
    entries.forEach((p,i)=>{p.darts=score.totalDarts[i];p.total=score.points[i]});
    return entries;
  }catch{return null}
}
export type Sheet={reports?:Record<string,string>;totals?:Record<string,Throws[]|null>;logs?:Record<string,Log>;results:Results;manual:Names;finished:boolean};
export type EventData={id?:string;name:string;start:string;plan:Plan;history:Record<number,Sheet>};
export type Player={stats:Throws;recorded:number;name:string;played:number;wins:number;draws:number;lost:number;diff:number;points:number;rank:number};
export const rankPlayer=(name:string):Player=>({stats:empty(),recorded:0,name,played:0,wins:0,draws:0,lost:0,diff:0,points:0,rank:0});
export function recordRankMatch(p:Player,diff:number,visit:Throws|undefined){
  if(visit){
    p.recorded++;
    p.stats.firstPoints+=visit.firstPoints;p.stats.firstDarts+=visit.firstDarts;
    p.stats.visits+=visit.visits;p.stats.sixties+=visit.sixties;p.stats.finishes+=visit.finishes;
    if(visit.fastest&&(!p.stats.fastest||visit.fastest<p.stats.fastest))p.stats.fastest=visit.fastest;
    p.stats.darts+=visit.darts;p.stats.total+=visit.total;
    p.stats.tons+=visit.tons;p.stats.big+=visit.big;p.stats.max+=visit.max;
    p.stats.high=Math.max(p.stats.high,visit.high);p.stats.best=Math.max(p.stats.best,visit.best);
  }
  p.played++;p.diff+=diff;
  if(diff>0)p.wins++;else if(diff===0)p.draws++;else p.lost++;
}

function placements(r:Round,list:Match[],results:Results){
  if(r.kind==='Round robin'){
    return standings(r,r.order,list,results).filter(p=>p.w+p.l+p.d>0).map(p=>({id:p.id,place:p.rank}));
  }
  const final=list.at(r.kind==='Knockout'&&r.third?-2:-1);
  if(!final)return [];
  const winner=(m:Match)=>results[m.key].a>results[m.key].b?m.a:m.b;
  const loser=(m:Match)=>winner(m)===m.a?m.b:m.a;
  const order=[{id:winner(final),place:1},{id:loser(final),place:2}];
  if(r.kind==='Knockout'&&r.third){
    const third=list.at(-1)!;
    order.push({id:winner(third),place:3},{id:loser(third),place:4});
  }
  const known=new Set(order.map(p=>p.id));
  for(const stage of [...new Set(list.map(m=>m.stage))].reverse()){
    const place=order.length+1;
    for(const m of list.filter(m=>m.stage===stage)){
      const id=loser(m);
      if(!known.has(id)){known.add(id);order.push({id,place})}
    }
  }
  return order;
}

export function clubResults(events:EventData[],names:Names){
  const years=new Map<string,Map<string,Player>>();
  const scored=new Set<string>();
  const results=events.flatMap(({name,start,plan,history})=>{
    const year=start.slice(0,4),players=years.get(year)||new Map<string,Player>();
    const display=(id:string)=>names[id]||plan.guests[id]||'Former player';
    const included=(id:string)=>!plan.lineups&&!!names[id]&&!plan.excluded.includes(id);
    const rounds=plan.rounds.flatMap((r,index)=>{
      const sheet=history[index];
      if(!sheet)return [];
      const list=matches(r,sheet.results,sheet.manual);
      const played=list.filter(m=>sheet.results[m.key]&&m.a&&m.b);
      if(!played.length)return [];
      const details=new Map(played.map(m=>[m.key,sheet.totals?.[m.key]??gameStats(sheet.logs?.[m.key],r,m,sheet.results[m.key])]));
      if(r.stats&&!plan.lineups){
        years.set(year,players);
        for(const m of played){
          const score=sheet.results[m.key];
          for(const id of [m.a,m.b]){
            if(!included(id))continue;
            const p=players.get(id)||rankPlayer(display(id));
            const diff=(score.a-score.b)*(id===m.a?1:-1);
            const visit=details.get(m.key)?.[id===m.a?0:1];
            recordRankMatch(p,diff,visit);
            players.set(id,p);
          }
        }
        if(plan.season.length&&index===plan.rounds.length-1&&plan.rounds.every((_,i)=>history[i]?.finished)&&played.length===list.length){
          scored.add(year);
          for(const {id,place} of placements(r,list,sheet.results)){
            const p=players.get(id);
            if(included(id)&&p)p.points+=plan.season[place-1]||0;
          }
        }
      }
      return [{title:'Round '+(index+1),kind:r.kind,done:sheet.finished,games:played.map(m=>{
        const score=sheet.results[m.key];
        return {report:sheet.reports?.[m.key],stats:details.get(m.key),...(plan.lineups?{members:[plan.lineups[m.a],plan.lineups[m.b]]}:{}),label:r.kind==='Round robin'?m.label:r.stages[m.stage].name,left:display(m.a),right:display(m.b),a:score.a,b:score.b,
          avgA:r.averages?score.avgA:null,avgB:r.averages?score.avgB:null};
      })}];
    });
    return rounds.length?[{name,start,rounds}]:[];
  });
  const rankings=Array.from(years,([year,players])=>{
    const points=scored.has(year);
    const average=(p:Player)=>p.stats.darts?Math.round(p.stats.total*300/p.stats.darts):0;
    const compare=(a:Player,b:Player)=>b.points-a.points||b.wins-a.wins||b.diff-a.diff||
      average(b)-average(a)||b.stats.high-a.stats.high||b.stats.max-a.stats.max||
      b.stats.big-a.stats.big||b.stats.tons-a.stats.tons||a.lost-b.lost;
    const rows=[...players.values()].sort(compare);
    rows.forEach((p,i)=>p.rank=i&&!compare(p,rows[i-1])?rows[i-1].rank:i+1);
    return {year,points,rows};
  }).filter(y=>y.rows.length);
  return {results,rankings};
}
