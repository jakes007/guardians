'use client';
export function PairIdentity({team,members,primary,active=false,showTeam=true}:{team:string;members:string[];primary?:number|null;active?:boolean;showTeam?:boolean}){
 const index=primary!=null&&members[primary]?primary:0;
 return <span className="pair-identity" aria-label={team}><span className="pair-name-rows" data-active={active||undefined}>{[index,...members.map((_,i)=>i).filter(i=>i!==index)].map(i=>i===index?<span key={i} className="name pair-primary" title={members[i]} data-throwing={active||undefined} aria-current={active?'true':undefined}>{members[i]}</span>:<span key={i} className="pair-partner" title={members[i]}>{members[i]}</span>)}</span>{showTeam&&<span className="pair-team-name" title={team}>{team}</span>}</span>;
}

export function MatchLegStrip({players,legs,teams=false,format}:{players:string[];legs:number[];teams?:boolean;format?:string}){
 return <div className="legs match-leg-strip" aria-label={`Legs: ${players[0]} ${legs[0]}, ${players[1]} ${legs[1]}`}>
   <span className="leg-side">{teams&&<span className="leg-team" title={players[0]}>{players[0]}</span>}</span>
   <span className="legs-center">{format&&<span className="legs-format">{format}</span>}<b>{legs[0]}<i/>{legs[1]}</b></span>
   <span className="leg-side">{teams&&<span className="leg-team" title={players[1]}>{players[1]}</span>}</span>
 </div>;
}
