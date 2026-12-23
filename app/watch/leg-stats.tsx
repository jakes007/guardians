import type {Feed,PlayerNameParts} from '@/lib/live-boards';
import './leg-stats.css';

function StackedName({name,parts}:{name:string;parts?:PlayerNameParts|null}){
  const [first,...rest]=name.trim().split(/\s+/);
  const firstName=parts?.firstName??first,surname=parts?.surname??rest.join(' ');
  return <strong className="fixture-player-name"><span>{firstName}</span>{surname&&<span>{surname}</span>}</strong>;
}

export function FixtureLegHeader({players,legs,playerNames}:{players:string[];legs:number[];playerNames?:(PlayerNameParts|null)[]}){
  return <div className="fixture-leg-header">
    <StackedName name={players[0]} parts={playerNames?.[0]}/>
    <div className="fixture-leg-score" role="group" aria-label={players[0]+' '+legs[0]+' legs, '+players[1]+' '+legs[1]+' legs'}><b>{legs[0]}</b><span>Legs</span><b>{legs[1]}</b></div>
    <StackedName name={players[1]} parts={playerNames?.[1]}/>
  </div>;
}

export function LegStats({board:b}:{board:Feed[number]['boards'][number]}){
  const d=b.detail!;
  return (<div className="leg-stats shared-leg-stats">
        <FixtureLegHeader players={b.players} legs={b.legs} playerNames={b.playerNames}/>
        {['Remaining','Darts','Match average','Highest visit','100+','140+','180s'].map((label,i)=>{
          const values=b.players.map((_,p)=>{
            const hits=d.rows.filter(row=>row.player===p);
            return [b.left[p],hits.at(-1)?.count||0,d.averages[p].toFixed(2),Math.max(0,...hits.map(h=>h.value)),...[100,140,180].map((n,j)=>hits.filter(h=>h.value>=n&&h.value<[140,180,181][j]).length)][i];
          });
          return <div key={label}><b>{values[0]}</b><span>{label}</span><b>{values[1]}</b></div>
        })}
      </div>);
}
