import {groups,groupMatches,standings,matches,type Match,type Names,type Round,type Results} from './fixtures';
import {gameStats,rankPlayer,recordRankMatch,type EventData,type Player,type Throws,type Sheet} from './club-results';

export type CompetitionRow=Omit<Player,'rank'>&{rank:number|null;guest:boolean;members?:string[];status?:string};
export type CompetitionTable={key:string;title:string;points:boolean;rows:CompetitionRow[];note?:string};
export type CompetitionRound={key:string;title:string;tables:CompetitionTable[];filters:CompetitionTable[];done:boolean};
export type CompetitionRanking={id:string;name:string;start:string;complete:boolean;participantType?:'Doubles';overall:CompetitionTable[];rounds:CompetitionRound[]};
export type CompetitionView={events:{id:string;name:string;start:string}[];selected:CompetitionRanking|null};

type Game={match:Match;score:Results[string];visits:Throws[]|null};
type PlayedRound={index:number;r:Round;sheet:Sheet;list:Match[];games:Game[];participants:string[]};
function collectRound(e:EventData,index:number):PlayedRound|null{
  const r=e.plan.rounds[index],sheet=e.history[index];
  if(!r||!sheet)return null;
  const list=matches(r,sheet.results,sheet.manual);
  const games=list.flatMap(match=>{
    const score=sheet.results[match.key];
    return score&&match.a&&match.b?[{match,score,visits:sheet.totals?.[match.key]??gameStats(sheet.logs?.[match.key],r,match,score)}]:[];
  });
  const participants=r.kind==='Round robin'?r.order:r.order.slice(0,r.count);
  return {index,r,sheet,list,games,participants};
}
function totals(games:Game[],display:(id:string)=>string){
  const players=new Map<string,Player>();
  for(const {match,score,visits} of games){
    for(const [i,id] of [match.a,match.b].entries()){
      const p=players.get(id)||rankPlayer(display(id));
      recordRankMatch(p,(score.a-score.b)*(i===0?1:-1),visits?.[i]);
      players.set(id,p);
    }
  }
  return players;
}

// Positions come from the bracket, never from the number of games won.
// Incomplete knockout rounds have no final ranking. Equal elimination stages tie.
export function knockoutPlaces(r:Round,list:Match[],results:Results){
  const place=new Map<string,number>();
  if(r.kind==='Round robin'||!list.length||list.some(m=>!m.a||!m.b||!results[m.key]))return place;
  const winner=(m:Match)=>results[m.key].a>results[m.key].b?m.a:m.b;
  const loser=(m:Match)=>winner(m)===m.a?m.b:m.a;
  const third=r.kind==='Knockout'&&r.third?list.at(-1):undefined;
  const final=list.at(third?-2:-1);
  if(!final)return place;
  place.set(winner(final),1);place.set(loser(final),2);
  if(third){place.set(winner(third),3);place.set(loser(third),4)}
  const losses=new Map<string,{count:number;stage:number}>();
  for(const m of list){
    const id=loser(m),old=losses.get(id);
    losses.set(id,{count:(old?.count??0)+1,stage:m.stage});
  }
  const eliminated=[...losses].filter(([id,l])=>!place.has(id)&&l.count>=(r.kind==='Double elimination'?2:1));
  for(const stage of [...new Set(eliminated.map(([,l])=>l.stage))].sort((a,b)=>b-a)){
    const rank=place.size+1;
    for(const [id,l] of eliminated)if(l.stage===stage)place.set(id,rank);
  }
  return place;
}

export function competitionRanking(e:EventData,names:Names):CompetitionRanking{
  const display=(id:string)=>e.plan.guests[id]||names[id]||'Former player';
  const row=(id:string,stats:Map<string,Player>,rank:number|null,points=0,status?:string):CompetitionRow=>{
    const p=stats.get(id)||rankPlayer(display(id));
    return {...p,rank,points,guest:!e.plan.lineups&&Object.hasOwn(e.plan.guests,id),...(e.plan.lineups?{members:e.plan.lineups[id]}:{}),status};
  };
  const rounds=e.plan.rounds.map((_,i)=>collectRound(e,i)).filter((r):r is PlayedRound=>!!r);
  const allStats=totals(rounds.flatMap(r=>r.games),display);
  const complete=e.plan.rounds.every((_,i)=>e.history[i]?.finished);
  function roundTables(round:PlayedRound,stats:Map<string,Player>,overall=false):CompetitionTable[]{
    const {r,index,sheet,list,games,participants}=round;
    const prefix=overall?'Round '+(index+1)+' | ':'';
    if(r.kind==='Round robin')return groups(r).map((ids,g)=>{
      const label='Group '+String.fromCharCode(65+g);
      const ranked=standings(r,ids,groupMatches(r,ids,g,sheet.results),sheet.results);
      return {key:'group-'+g,title:prefix+label,points:r.points,rows:ranked.map(p=>row(p.id,stats,p.rank,p.points,r.disabled?.includes(p.id)?'Disabled':undefined)),
        note:overall?'Positions and points from this group; statistics across all completed rounds.':undefined};
    });
    const places=knockoutPlaces(r,list,sheet.results);
    const losses=new Map<string,number>(),reached=new Map<string,number>();
    for(const {match:m,score} of games){
      const loser=score.a>score.b?m.b:m.a;
      losses.set(loser,(losses.get(loser)||0)+1);
      for(const id of [m.a,m.b])reached.set(id,Math.max(reached.get(id)??-1,m.stage));
    }
    const ordered=participants.slice().sort((a,b)=>(places.get(a)??Infinity)-(places.get(b)??Infinity)||
      (reached.get(b)??-1)-(reached.get(a)??-1)||display(a).localeCompare(display(b)));
    const displayRow=(id:string,stats:Map<string,Player>)=>row(id,stats,places.get(id)??null,0,
      places.has(id)?undefined:!reached.has(id)?'No completed match':(losses.get(id)||0)>=(r.kind==='Double elimination'?2:1)?'Eliminated':'In contention');
    return [{key:'knockout',title:prefix+r.kind+(places.size?' | Finishing positions':' | In progress'),points:false,rows:ordered.map(id=>displayRow(id,stats)),
      note:places.size?(overall?'Finishing positions from this knockout; statistics across all completed rounds.':undefined):'Final positions appear once all knockout matches are completed. Statistics include completed games only.'}];
  }
  const roundViews=rounds.map(round=>{
    const stats=totals(round.games,display),tables=roundTables(round,stats);
    let filters:CompetitionTable[]=tables;
    if(round.r.kind!=='Round robin'){
      const rankById=knockoutPlaces(round.r,round.list,round.sheet.results);
      filters=round.r.stages.flatMap((stage,i)=>{
        const played=round.games.filter(g=>g.match.stage===i);
        if(!played.length)return [];
        const stageStats=totals(played,display);
        const ids=[...stageStats.keys()].sort((a,b)=>(rankById.get(a)??Infinity)-(rankById.get(b)??Infinity)||display(a).localeCompare(display(b)));
        return [{key:'stage-'+i,title:stage.name,points:false,rows:ids.map(id=>row(id,stageStats,rankById.get(id)??null)),
          note:'Statistics for this stage only. Places, when available, are the overall knockout finishing positions.'}];
      });
    }
    return {key:String(round.index),title:'Round '+(round.index+1)+' | '+round.r.kind,tables,filters,done:round.sheet.finished};
  });
  const latest=rounds.at(-1);
  const overall=latest?roundTables(latest,allStats,true):[];
  if(latest){
    const visible=new Set(latest.participants);
    const earlier=[...new Set(rounds.flatMap(r=>r.participants))].filter(id=>!visible.has(id));
    if(earlier.length)overall.push({key:'earlier',title:'Earlier-round participants',points:false,rows:earlier.map(id=>row(id,allStats,null,0,'Did not reach this round')),note:'No overall finishing place is assigned to players who did not reach the latest round.'});
  }
  return {id:e.id??'',name:e.name,start:e.start,complete,...(e.plan.lineups?{participantType:'Doubles' as const}:{}),overall,rounds:roundViews};
}
