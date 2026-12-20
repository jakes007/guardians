import {matches,standings,type Plan,type Names,type Results,type Round,type Match} from './fixtures';
export type Sheet={results:Results;manual:Names;finished:boolean};
export type EventData={name:string;start:string;plan:Plan;history:Record<number,Sheet>};
type Player={name:string;played:number;wins:number;draws:number;lost:number;diff:number;points:number;rank:number};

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
    const included=(id:string)=>!!names[id]&&!plan.excluded.includes(id);
    const rounds=plan.rounds.flatMap((r,index)=>{
      const sheet=history[index];
      if(!sheet)return [];
      const list=matches(r,sheet.results,sheet.manual);
      const played=list.filter(m=>sheet.results[m.key]&&m.a&&m.b);
      if(!played.length)return [];
      if(r.stats){
        years.set(year,players);
        for(const m of played){
          const score=sheet.results[m.key];
          for(const id of [m.a,m.b]){
            if(!included(id))continue;
            const p=players.get(id)||{name:display(id),played:0,wins:0,draws:0,lost:0,diff:0,points:0,rank:0};
            const diff=(score.a-score.b)*(id===m.a?1:-1);
            p.played++;p.diff+=diff;
            if(diff>0)p.wins++;else if(diff===0)p.draws++;else p.lost++;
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
        return {label:r.kind==='Round robin'?m.label:r.stages[m.stage].name,left:display(m.a),right:display(m.b),a:score.a,b:score.b,
          avgA:r.averages?score.avgA:null,avgB:r.averages?score.avgB:null};
      })}];
    });
    return rounds.length?[{name,start,rounds}]:[];
  });
  const rankings=Array.from(years,([year,players])=>{
    const points=scored.has(year);
    const compare=(a:Player,b:Player)=>b.points-a.points||b.wins-a.wins||b.diff-a.diff;
    const rows=[...players.values()].sort((a,b)=>compare(a,b)||a.name.localeCompare(b.name));
    rows.forEach((p,i)=>p.rank=i&&!compare(p,rows[i-1])?rows[i-1].rank:i+1);
    return {year,points,rows};
  }).filter(y=>y.rows.length);
  return {results,rankings};
}
