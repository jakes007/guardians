import type {Feed} from '@/lib/live-boards';

function StackedName({name}:{name:string}){
  const [first,...rest]=name.trim().split(/\s+/);
  return <strong className="fixture-player-name"><span>{first}</span>{rest.length>0&&<span>{rest.join(' ')}</span>}</strong>;
}

export function FixtureLegHeader({players,legs}:{players:string[];legs:number[]}){
  return <div className="fixture-leg-header">
    <StackedName name={players[0]}/>
    <div className="fixture-leg-score" aria-label={players[0]+' '+legs[0]+' legs, '+players[1]+' '+legs[1]+' legs'}><b>{legs[0]}</b><span>Legs</span><b>{legs[1]}</b></div>
    <StackedName name={players[1]}/>
  </div>;
}

export function LegStats({board:b,fixture=false}:{board:Feed[number]['boards'][number];fixture?:boolean}){
  const d=b.detail!;
  return (<div className="leg-stats">
        {fixture?<FixtureLegHeader players={b.players} legs={b.legs}/>:<div><strong>{b.players[0]} <b className="stats-leg-count" aria-label={b.legs[0]+' legs won'}>{b.legs[0]}</b></strong><span>Legs</span><strong><b className="stats-leg-count" aria-label={b.legs[1]+' legs won'}>{b.legs[1]}</b> {b.players[1]}</strong></div>}
        {['Remaining','Darts','Match average','Highest visit','100+','140+','180s'].map((label,i)=>{
          const values=b.players.map((_,p)=>{
            const hits=d.rows.filter(row=>row.player===p);
            return [b.left[p],hits.at(-1)?.count||0,d.averages[p].toFixed(2),Math.max(0,...hits.map(h=>h.value)),...[100,140,180].map((n,j)=>hits.filter(h=>h.value>=n&&h.value<[140,180,181][j]).length)][i];
          });
          return <div key={label}><b>{values[0]}</b><span>{label}</span><b>{values[1]}</b></div>
        })}
      </div>);
}
